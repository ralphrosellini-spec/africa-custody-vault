// ============================================================
// src/events/EventEmitter.ts
// RabbitMQ event emitter + webhook dispatcher
// ============================================================

import amqp, { ChannelModel, Channel, ConsumeMessage } from 'amqplib';
import { createHmac } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { EventType } from '../types/index';
import { CustodyVaultEvent } from './EventTypes';
import {
  buildFireblocksWebhookPayload,
  loadJwsPrivateKey,
  signFireblocksDetachedJws,
} from './FireblocksWebhook';
import { logger } from '../utils/logger';
import { config } from '../utils/config';

export class CustodyEventEmitter {
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;
  private isConnecting = false;
  private isWebhookConsumerRunning = false;
  private isMock = false;

  private readonly exchangeName = config.RABBITMQ_EXCHANGE;
  private readonly dlxExchangeName = `${config.RABBITMQ_EXCHANGE}.dlx`;
  private readonly webhookQueueName = config.RABBITMQ_WEBHOOK_QUEUE;
  private readonly dlqQueueName = `${config.RABBITMQ_WEBHOOK_QUEUE}.dlq`;

  /**
   * Connect to RabbitMQ broker and initialize durable topic exchange, webhook queue, and DLQ.
   */
  public async connect(url?: string): Promise<void> {
    if (this.connection && this.channel) {
      return;
    }

    if (this.isConnecting) {
      logger.warn('[EventEmitter] Connection attempt already in progress.');
      return;
    }

    this.isConnecting = true;
    const amqpUrl = url ?? config.RABBITMQ_URL;

    try {
      logger.info(`[EventEmitter] Connecting to RabbitMQ at ${amqpUrl.replace(/\/\/.*@/, '//<credentials>@')}...`);
      this.connection = await amqp.connect(amqpUrl);

      this.connection.on('error', (err: Error) => {
        logger.error('[EventEmitter] RabbitMQ connection error:', err);
      });

      this.connection.on('close', () => {
        logger.warn('[EventEmitter] RabbitMQ connection closed.');
        this.connection = null;
        this.channel = null;
        this.isWebhookConsumerRunning = false;
      });

      this.channel = await this.connection.createChannel();

      // Ensure prefetch limit to avoid flooding consumer
      await this.channel.prefetch(10);

      // 1. Setup Dead Letter Exchange and Queue
      await this.channel.assertExchange(this.dlxExchangeName, 'direct', { durable: true });
      await this.channel.assertQueue(this.dlqQueueName, { durable: true });
      await this.channel.bindQueue(this.dlqQueueName, this.dlxExchangeName, this.dlqQueueName);

      // 2. Setup Primary Topic Exchange
      await this.channel.assertExchange(this.exchangeName, 'topic', { durable: true });

      // 3. Setup Primary Webhook Queue with Dead Letter routing
      await this.channel.assertQueue(this.webhookQueueName, {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': this.dlxExchangeName,
          'x-dead-letter-routing-key': this.dlqQueueName,
        },
      });

      // Bind all custody vault events to webhook queue
      await this.channel.bindQueue(this.webhookQueueName, this.exchangeName, 'custody.event.#');

      logger.info('[EventEmitter] RabbitMQ connected and topologies asserted successfully.');
    } catch (error) {
      logger.warn('[EventEmitter] RabbitMQ broker not reachable on port 5672. Operating in mock event bus mode.');
      this.isMock = true;
      this.connection = null;
      this.channel = null;
      return;
    } finally {
      this.isConnecting = false;
    }
  }

  /**
   * Gracefully close channel and connection.
   */
  public async disconnect(): Promise<void> {
    try {
      this.isWebhookConsumerRunning = false;
      if (this.channel) {
        await this.channel.close();
        this.channel = null;
      }
      if (this.connection) {
        await this.connection.close();
        this.connection = null;
      }
      logger.info('[EventEmitter] RabbitMQ disconnected successfully.');
    } catch (error) {
      logger.error('[EventEmitter] Error during RabbitMQ disconnect:', error);
      throw error;
    }
  }

  /**
   * Sign payload data using HMAC SHA-256.
   */
  private generateHmacSignature(payload: string): string {
    const secret = config.HMAC_SECRET;
    return createHmac('sha256', secret).update(payload).digest('hex');
  }

  private recentEvents: CustodyVaultEvent[] = [];
  private deliveryLogs: Array<{
    eventId: string;
    eventType: string;
    targetUrl: string;
    mode: string;
    httpStatus: number | null;
    ok: boolean;
    attempts: number;
    deliveredAt: string;
    error: string | null;
    payloadPreview: string;
  }> = [];

  /**
   * Return recent emitted events (up to 50) for monitoring and audits.
   */
  public getRecentEvents(): CustodyVaultEvent[] {
    return [...this.recentEvents];
  }

  public getWebhookConfig(): {
    targetUrl: string | null;
    mode: string;
    keyId: string;
    jwsKeyLoaded: boolean;
    maxRetries: number;
  } {
    const targetUrl = config.WEBHOOK_AFRICACRYPTO_URL ?? null;
    const mode =
      config.WEBHOOK_MODE === 'fireblocks' || (targetUrl?.includes('/fireblocks/webhook') ?? false)
        ? 'fireblocks'
        : 'custody-hmac';
    const jwsKeyLoaded = Boolean(loadJwsPrivateKey(config.WEBHOOK_JWS_PRIVATE_KEY_PATH));
    return {
      targetUrl,
      mode,
      keyId: config.WEBHOOK_JWS_KEY_ID,
      jwsKeyLoaded,
      maxRetries: config.WEBHOOK_MAX_RETRIES,
    };
  }

  public getDeliveryLogs() {
    return [...this.deliveryLogs];
  }

  private recordDelivery(entry: {
    eventId: string;
    eventType: string;
    targetUrl: string;
    mode: string;
    httpStatus: number | null;
    ok: boolean;
    attempts: number;
    error: string | null;
    payloadPreview: string;
  }): void {
    this.deliveryLogs.unshift({
      ...entry,
      deliveredAt: new Date().toISOString(),
    });
    if (this.deliveryLogs.length > 50) {
      this.deliveryLogs.pop();
    }
  }

  public async sendTestWebhookPing(): Promise<{
    ok: boolean;
    httpStatus: number | null;
    responseText: string;
    targetUrl: string | null;
    sentAt: string;
  }> {
    const webhookUrl = config.WEBHOOK_AFRICACRYPTO_URL ?? null;
    if (!webhookUrl) {
      return {
        ok: false,
        httpStatus: null,
        responseText: 'WEBHOOK_AFRICACRYPTO_URL is not configured',
        targetUrl: null,
        sentAt: new Date().toISOString(),
      };
    }

    const eventId = `ping-${uuidv4()}`;
    const timestamp = new Date().toISOString();
    const useFireblocks =
      config.WEBHOOK_MODE === 'fireblocks' || webhookUrl.includes('/fireblocks/webhook');

    const bodyObj = useFireblocks
      ? {
          id: eventId,
          eventType: 'custody.webhook.ping',
          createdAt: Date.now(),
          data: { id: eventId, status: 'PING', source: 'custody-vault-admin' },
        }
      : {
          eventId,
          eventType: 'custody.webhook.ping',
          timestamp,
          data: { status: 'PING', source: 'custody-vault-admin' },
        };

    const body = JSON.stringify(bodyObj);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (useFireblocks) {
      const pem = loadJwsPrivateKey(config.WEBHOOK_JWS_PRIVATE_KEY_PATH);
      if (pem) {
        headers['fireblocks-webhook-signature'] = signFireblocksDetachedJws(
          body,
          pem,
          config.WEBHOOK_JWS_KEY_ID,
        );
      }
    } else {
      const sig = this.generateHmacSignature(`${timestamp}.${eventId}.custody.webhook.ping.${JSON.stringify(bodyObj.data)}`);
      headers['X-Vault-Signature'] = `sha256=${sig}`;
    }

    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(10_000),
    });
    const responseText = await res.text().catch(() => '');
    this.recordDelivery({
      eventId,
      eventType: 'custody.webhook.ping',
      targetUrl: webhookUrl,
      mode: useFireblocks ? 'fireblocks' : 'custody-hmac',
      httpStatus: res.status,
      ok: res.ok,
      attempts: 1,
      error: res.ok ? null : responseText.slice(0, 200),
      payloadPreview: body.slice(0, 260),
    });

    return {
      ok: res.ok,
      httpStatus: res.status,
      responseText,
      targetUrl: webhookUrl,
      sentAt: new Date().toISOString(),
    };
  }

  /**
   * Create signed envelope and publish event to the RabbitMQ exchange with persistent delivery mode.
   */
  public async emit<T>(eventType: EventType, data: T): Promise<void> {
    const eventId = uuidv4();
    const timestamp = new Date().toISOString();
    const payloadString = JSON.stringify(data);
    const signature = this.generateHmacSignature(`${timestamp}.${eventId}.${eventType}.${payloadString}`);

    const envelope: CustodyVaultEvent<T> = {
      eventId,
      eventType,
      timestamp,
      signature: `sha256=${signature}`,
      data,
    };

    this.recentEvents.unshift(envelope as CustodyVaultEvent);
    if (this.recentEvents.length > 50) this.recentEvents.pop();

    if (!this.channel && !this.isMock) {
      logger.warn(`[EventEmitter] Channel not initialized. Attempting auto-reconnect for event [${eventType}]...`);
      try {
        await this.connect();
      } catch (connErr) {
        logger.error(`[EventEmitter] Cannot emit event [${eventType}] — RabbitMQ unavailable.`, connErr);
        throw connErr;
      }
    }

    if (this.isMock) {
      logger.info(`[EventEmitter:Mock] Emitted event [${eventType}] ID: ${eventId}`, { data });
      if (config.WEBHOOK_AFRICACRYPTO_URL) {
        void this.deliverDirectWebhook(envelope as CustodyVaultEvent);
      }
      return;
    }

    if (!this.channel) {
      throw new Error(`[EventEmitter] Channel unavailable after connect. Event [${eventType}] dropped.`);
    }

    const routingKey = `custody.event.${eventType.toLowerCase().replace(/_/g, '.')}`;
    const buffer = Buffer.from(JSON.stringify(envelope));

    const published = this.channel.publish(this.exchangeName, routingKey, buffer, {
      persistent: true,
      messageId: eventId,
      timestamp: Date.now(),
      contentType: 'application/json',
      type: eventType,
    });

    if (!published) {
      logger.warn(`[EventEmitter] RabbitMQ write buffer full. Event [${eventType}] queued in memory.`);
    } else {
      logger.info(`[EventEmitter] Published event [${eventType}] ID: ${eventId} to key: ${routingKey}`);
    }
  }

  private buildOutboundRequest(webhookUrl: string, envelope: CustodyVaultEvent): {
    body: string;
    headers: Record<string, string>;
  } {
    const useFireblocks =
      config.WEBHOOK_MODE === 'fireblocks' || webhookUrl.includes('/fireblocks/webhook');

    if (useFireblocks) {
      const fbPayload = buildFireblocksWebhookPayload(envelope);
      const body = JSON.stringify(fbPayload);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Vault-Event-Id': envelope.eventId,
        'X-Vault-Event-Type': envelope.eventType,
        'X-Vault-Signature': envelope.signature,
        'X-Vault-Timestamp': envelope.timestamp,
      };

      const pem = loadJwsPrivateKey(config.WEBHOOK_JWS_PRIVATE_KEY_PATH);
      if (pem) {
        headers['fireblocks-webhook-signature'] = signFireblocksDetachedJws(
          body,
          pem,
          config.WEBHOOK_JWS_KEY_ID,
        );
      } else {
        logger.warn('[EventEmitter] WEBHOOK_JWS_PRIVATE_KEY_PATH not loaded; sending without detached JWS header');
      }
      return { body, headers };
    }

    return {
      body: JSON.stringify(envelope),
      headers: {
        'Content-Type': 'application/json',
        'X-Vault-Event-Id': envelope.eventId,
        'X-Vault-Event-Type': envelope.eventType,
        'X-Vault-Signature': envelope.signature,
        'X-Vault-Timestamp': envelope.timestamp,
      },
    };
  }

  private async postWebhookWithRetries(
    webhookUrl: string,
    envelope: CustodyVaultEvent,
    maxAttempts: number,
  ): Promise<boolean> {
    const { body, headers } = this.buildOutboundRequest(webhookUrl, envelope);
    const mode =
      config.WEBHOOK_MODE === 'fireblocks' || webhookUrl.includes('/fireblocks/webhook')
        ? 'fireblocks'
        : 'custody-hmac';
    let lastStatus: number | null = null;
    let lastError: string | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      try {
        logger.info(
          `[EventEmitter] Delivering webhook attempt ${attempt}/${maxAttempts} for event [${envelope.eventType}] ID: ${envelope.eventId}`,
        );

        const response = await fetch(webhookUrl, {
          method: 'POST',
          headers,
          body,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);
        lastStatus = response.status;

        if (response.ok) {
          logger.info(
            `[EventEmitter] Webhook delivered [${envelope.eventType}] ID: ${envelope.eventId}: HTTP ${response.status}`,
          );
          this.recordDelivery({
            eventId: envelope.eventId,
            eventType: envelope.eventType,
            targetUrl: webhookUrl,
            mode,
            httpStatus: response.status,
            ok: true,
            attempts: attempt,
            error: null,
            payloadPreview: body.slice(0, 260),
          });
          return true;
        }

        const responseText = await response.text().catch(() => '');
        lastError = responseText.slice(0, 200) || `HTTP ${response.status}`;
        logger.warn(
          `[EventEmitter] Webhook HTTP ${response.status} on attempt ${attempt}/${maxAttempts} [${envelope.eventType}]: ${responseText}`,
        );
      } catch (err: unknown) {
        clearTimeout(timeoutId);
        const errorMessage = err instanceof Error ? err.message : String(err);
        lastError = errorMessage;
        logger.warn(
          `[EventEmitter] Webhook error on attempt ${attempt}/${maxAttempts} [${envelope.eventType}]: ${errorMessage}`,
        );
      }

      if (attempt < maxAttempts) {
        const delay = config.WEBHOOK_RETRY_DELAY_MS * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    this.recordDelivery({
      eventId: envelope.eventId,
      eventType: envelope.eventType,
      targetUrl: webhookUrl,
      mode,
      httpStatus: lastStatus,
      ok: false,
      attempts: maxAttempts,
      error: lastError,
      payloadPreview: body.slice(0, 260),
    });

    return false;
  }

  /**
   * Start consumer on the webhook queue to deliver HTTP POST callbacks to AfricaCrypto.
   */
  public async startWebhookDelivery(): Promise<void> {
    if (this.isMock) {
      logger.info('[EventEmitter:Mock] Webhook delivery skipped (mock mode — RabbitMQ not connected).');
      return;
    }

    if (!this.channel) {
      await this.connect();
    }

    if (!this.channel) {
      throw new Error('[EventEmitter] Cannot start webhook delivery: channel unavailable.');
    }

    if (this.isWebhookConsumerRunning) {
      logger.warn('[EventEmitter] Webhook consumer already running.');
      return;
    }

    this.isWebhookConsumerRunning = true;
    logger.info(`[EventEmitter] Starting webhook delivery consumer on queue '${this.webhookQueueName}'...`);

    await this.channel.consume(
      this.webhookQueueName,
      async (msg: ConsumeMessage | null) => {
        if (!msg) {
          return;
        }

        const rawContent = msg.content.toString();
        let envelope: CustodyVaultEvent;

        try {
          envelope = JSON.parse(rawContent) as CustodyVaultEvent;
        } catch (parseError) {
          logger.error('[EventEmitter] Unparseable message format. Routing to DLQ directly.', {
            error: parseError,
            rawContent,
          });
          this.channel?.nack(msg, false, false);
          return;
        }

        const webhookUrl = config.WEBHOOK_AFRICACRYPTO_URL;
        if (!webhookUrl) {
          logger.error('[EventEmitter] No webhook URL configured. Nacking message to requeue.', {
            eventId: envelope.eventId,
          });
          this.channel?.nack(msg, false, true);
          return;
        }

        const delivered = await this.postWebhookWithRetries(webhookUrl, envelope, config.WEBHOOK_MAX_RETRIES);
        if (delivered) {
          this.channel?.ack(msg);
        } else {
          logger.error(
            `[EventEmitter] Max delivery attempts (${config.WEBHOOK_MAX_RETRIES}) exhausted for event [${envelope.eventType}] ID: ${envelope.eventId}. Moving to DLQ.`,
          );
          this.channel?.nack(msg, false, false);
        }
      },
      { noAck: false },
    );
  }

  private async deliverDirectWebhook(envelope: CustodyVaultEvent): Promise<void> {
    const webhookUrl = config.WEBHOOK_AFRICACRYPTO_URL;
    if (!webhookUrl) return;
    await this.postWebhookWithRetries(webhookUrl, envelope, config.WEBHOOK_MAX_RETRIES);
  }
}

export const eventEmitter = new CustodyEventEmitter();
