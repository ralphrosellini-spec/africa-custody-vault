// ============================================================
// src/listeners/DepositListenerManager.ts
// Starts per-network ConfirmationTrackers + sweep scheduler
// ============================================================

import cron from 'node-cron';
import { logger } from '../utils/logger';
import { getRegisteredNetworks } from '../chains/index';
import { ConfirmationTracker } from './ConfirmationTracker';
import { SweepService } from '../services/SweepService';
import { Network } from '../types/index';

interface ListenerHealth {
  healthy: boolean;
  lastPollAt: string;
  network: string;
}

export class DepositListenerManager {
  private trackers = new Map<string, ConfirmationTracker>();
  private sweepJobs = new Map<string, cron.ScheduledTask>();
  private sweepService = new SweepService();
  private healthMap = new Map<string, ListenerHealth>();

  async startAll(): Promise<void> {
    const networks = getRegisteredNetworks();
    logger.info('[ListenerManager] Starting listeners', { networks });

    let index = 0;
    for (const network of networks) {
      // Stagger initial poll per network by 2.5s so all 10 chains do not burst Alchemy simultaneously
      const initialDelayMs = 2_000 + index * 2_500;
      index += 1;

      const tracker = new ConfirmationTracker(network, (healthy: boolean) => {
        this.healthMap.set(network, {
          healthy,
          lastPollAt: new Date().toISOString(),
          network,
        });
      }, initialDelayMs);

      tracker.start();
      this.trackers.set(network, tracker);
      this.healthMap.set(network, {
        healthy: true,
        lastPollAt: new Date().toISOString(),
        network,
      });

      // Start sweep cycle every 5 minutes for this network
      const sweepJob = cron.schedule('*/5 * * * *', () => {
        void this.sweepService.runSweepCycle(network as Network);
      });
      this.sweepJobs.set(network, sweepJob);

      logger.info('[ListenerManager] Started listener + sweep cycle', { network });
    }
  }

  async stop(): Promise<void> {
    // Stop all trackers
    for (const [network, tracker] of this.trackers) {
      tracker.stop();
      logger.info('[ListenerManager] Stopped tracker', { network });
    }
    this.trackers.clear();

    // Stop all sweep jobs
    for (const [, job] of this.sweepJobs) {
      job.stop();
    }
    this.sweepJobs.clear();
  }

  getHealthStatus(): Record<string, ListenerHealth> {
    const result: Record<string, ListenerHealth> = {};
    for (const [network, health] of this.healthMap) {
      result[network] = health;
    }
    return result;
  }
}
