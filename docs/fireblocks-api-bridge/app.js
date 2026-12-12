// ============================================================
// Drop-in replacement for fireblocks-api/app.js
// Routes all Fireblocks SDK calls to AfricaCrypto Custody Vault
// while preserving the exact exports and response formats expected
// by fireblocks-api/index.js and the .NET backend.
// ============================================================

import crypto from "crypto";
import axios from "axios";
import { v4 as uuidv4 } from "uuid";
import dotenv from "dotenv";

dotenv.config();

const CUSTODY_VAULT_URL = (process.env.CUSTODY_VAULT_URL || "https://vault.africacrypto.com").replace(/\/+$/, "");
const CUSTODY_API_KEY = process.env.CUSTODY_API_KEY;
const CUSTODY_ADMIN_API_KEY = process.env.CUSTODY_ADMIN_API_KEY || CUSTODY_API_KEY;
const CUSTODY_HMAC_SECRET = process.env.CUSTODY_HMAC_SECRET;
const OMNIBUS_VAULT_ID = process.env.OMNIBUS_VAULT_ID || "omnibus";

if (!CUSTODY_API_KEY || !CUSTODY_HMAC_SECRET) {
  throw new Error("Missing required CUSTODY_API_KEY or CUSTODY_HMAC_SECRET environment variables");
}

// Map Fireblocks Asset IDs <-> Custody Vault { asset, network }
const ASSET_MAP = {
  BTC: { asset: "BTC", network: "BTC", fbId: "BTC" },
  ETH: { asset: "ETH", network: "ETH", fbId: "ETH" },
  BNB: { asset: "BNB", network: "BSC", fbId: "BNB_BSC" },
  BNB_BSC: { asset: "BNB", network: "BSC", fbId: "BNB_BSC" },
  BSC: { asset: "BNB", network: "BSC", fbId: "BNB_BSC" },
  BEP20: { asset: "BNB", network: "BSC", fbId: "BNB_BSC" },
  POL: { asset: "POL", network: "POLYGON", fbId: "MATIC_POLYGON" },
  MATIC: { asset: "POL", network: "POLYGON", fbId: "MATIC_POLYGON" },
  MATIC_POLYGON: { asset: "POL", network: "POLYGON", fbId: "MATIC_POLYGON" },
  POLYGON: { asset: "POL", network: "POLYGON", fbId: "MATIC_POLYGON" },
  AVAX: { asset: "AVAX", network: "AVAX", fbId: "AVAX" },
  AVAXC: { asset: "AVAX", network: "AVAX", fbId: "AVAX" },
  AVAX_C: { asset: "AVAX", network: "AVAX", fbId: "AVAX" },
  LTC: { asset: "LTC", network: "LTC", fbId: "LTC" },
  DOGE: { asset: "DOGE", network: "DOGE", fbId: "DOGE" },
  TRX: { asset: "TRX", network: "TRX", fbId: "TRX" },
  TRC20: { asset: "TRX", network: "TRX", fbId: "TRX" },
  ERC20: { asset: "ETH", network: "ETH", fbId: "ETH" },
  SOL: { asset: "SOL", network: "SOL", fbId: "SOL" },
  XRP: { asset: "XRP", network: "XRP", fbId: "XRP" },
  USDT: { asset: "USDT_ERC20", network: "ETH", fbId: "USDT_ERC20" },
  USDT_ERC20: { asset: "USDT_ERC20", network: "ETH", fbId: "USDT_ERC20" },
  USDT_BEP20: { asset: "USDT_BEP20", network: "BSC", fbId: "USDT_BSC" },
  USDT_BSC: { asset: "USDT_BEP20", network: "BSC", fbId: "USDT_BSC" },
  USDT_POLYGON: { asset: "USDT_POLYGON", network: "POLYGON", fbId: "USDT_POLYGON" },
  USDT_MATIC: { asset: "USDT_POLYGON", network: "POLYGON", fbId: "USDT_POLYGON" },
  USDT_TRC20: { asset: "USDT_TRC20", network: "TRX", fbId: "USDT_TRX" },
  USDT_TRX: { asset: "USDT_TRC20", network: "TRX", fbId: "USDT_TRX" },
  TRX_USDT_S2UZ: { asset: "USDT_TRC20", network: "TRX", fbId: "USDT_TRX" },
  USDC: { asset: "USDC_ERC20", network: "ETH", fbId: "USDC" },
  USDC_ERC20: { asset: "USDC_ERC20", network: "ETH", fbId: "USDC" },
  USDC_BSC: { asset: "USDC_BSC", network: "BSC", fbId: "USDC_BSC" },
  USDC_POLYGON: { asset: "USDC_POLYGON", network: "POLYGON", fbId: "USDC_POLYGON" },
  USDC_MATIC: { asset: "USDC_POLYGON", network: "POLYGON", fbId: "USDC_POLYGON" },
  ADA_BSC: { asset: "ADA_BSC", network: "BSC", fbId: "ADA_BSC" },
  ALICE_BSC: { asset: "ALICE_BSC", network: "BSC", fbId: "ALICE_BSC" },
  APE_BSC: { asset: "APE_BSC", network: "BSC", fbId: "APE_BSC" },
  LINK_BSC: { asset: "LINK_BSC", network: "BSC", fbId: "LINK_BSC" },
  SHIB_BSC: { asset: "SHIB_BSC", network: "BSC", fbId: "SHIB_BSC" },
};

const SUPPORTED_FB_IDS = [
  "BTC", "ETH", "BNB_BSC", "MATIC_POLYGON", "AVAX", "LTC", "DOGE", "TRX", "SOL", "XRP",
  "USDT_ERC20", "USDT_BSC", "USDT_POLYGON", "USDT_TRX",
  "USDC", "USDC_BSC", "USDC_POLYGON",
  "ADA_BSC", "ALICE_BSC", "APE_BSC", "LINK_BSC", "SHIB_BSC",
];

function resolveAsset(assetId) {
  const key = String(assetId || "").trim().toUpperCase();
  const entry = ASSET_MAP[key];
  if (!entry) {
    throw new Error(`Unsupported asset in Custody Vault (Phase 1): ${assetId}`);
  }
  return entry;
}

function toFireblocksAssetId(asset, network) {
  const byAsset = ASSET_MAP[String(asset || "").toUpperCase()];
  if (byAsset) return byAsset.fbId;
  const byNet = ASSET_MAP[String(network || "").toUpperCase()];
  return byNet ? byNet.fbId : String(asset || "").toUpperCase();
}

async function vaultRequest(method, path, bodyObj = null, apiKey = CUSTODY_API_KEY) {
  const timestamp = Date.now().toString();
  const rawBody = bodyObj !== null ? JSON.stringify(bodyObj) : "";
  const cleanPath = path.split("?")[0];
  const message = `${timestamp}.${method.toUpperCase()}.${cleanPath}.${rawBody}`;
  const signature = crypto
    .createHmac("sha256", CUSTODY_HMAC_SECRET)
    .update(message)
    .digest("hex");

  const res = await axios({
    method,
    url: `${CUSTODY_VAULT_URL}${path}`,
    data: bodyObj !== null ? bodyObj : undefined,
    timeout: 15000,
    headers: {
      "Content-Type": "application/json",
      "X-Api-Key": apiKey,
      "X-Timestamp": timestamp,
      "X-Signature": signature,
    },
  });

  return res.data?.data ?? res.data;
}

// 1. Create Vault Account -> registers user & derives all 10 chain wallets
// Returns numeric Fireblocks-compatible vaultId (e.g. "10008")
export async function createVaultAccount(vaultName) {
  const wallets = await vaultRequest("POST", "/api/v1/wallets", { externalUserId: String(vaultName) });
  const first = Array.isArray(wallets) && wallets[0] ? wallets[0] : null;
  return String(first?.vaultId || vaultName);
}

export async function getUsers() {
  return [];
}

// 2. Get Vault Account & all asset balances
export async function getVault(vaultAccountId) {
  const userId = encodeURIComponent(String(vaultAccountId));
  const [balances, wallets] = await Promise.all([
    vaultRequest("GET", `/api/v1/balance/${userId}`).catch(() => []),
    vaultRequest("GET", `/api/v1/wallets/${userId}`).catch(() => []),
  ]);

  const firstWallet = Array.isArray(wallets) && wallets[0] ? wallets[0] : null;

  const assetsMap = new Map();
  for (const fbId of SUPPORTED_FB_IDS) {
    assetsMap.set(fbId, {
      id: fbId,
      total: "0",
      balance: "0",
      available: "0",
      pending: "0",
      frozen: "0",
      lockedAmount: "0",
    });
  }
  for (const w of Array.isArray(wallets) ? wallets : []) {
    const fbId = toFireblocksAssetId(w.network, w.network);
    if (!assetsMap.has(fbId)) {
      assetsMap.set(fbId, {
        id: fbId,
        total: "0",
        balance: "0",
        available: "0",
        pending: "0",
        frozen: "0",
        lockedAmount: "0",
      });
    }
  }
  for (const b of Array.isArray(balances) ? balances : []) {
    const fbId = toFireblocksAssetId(b.asset, b.network);
    const bal = String(b.availableBalance ?? "0");
    assetsMap.set(fbId, {
      id: fbId,
      total: bal,
      balance: bal,
      available: bal,
      pending: "0",
      frozen: "0",
      lockedAmount: "0",
    });
  }

  return {
    id: String(firstWallet?.vaultId || vaultAccountId),
    name: String(firstWallet?.externalUserId || vaultAccountId),
    hiddenOnUI: false,
    autoFuel: false,
    assets: Array.from(assetsMap.values()),
  };
}

export async function getVaultBalance(vaultAccountId, assetId) {
  const { asset, network } = resolveAsset(assetId);
  const userId = encodeURIComponent(String(vaultAccountId));
  const balances = await vaultRequest(
    "GET",
    `/api/v1/balance/${userId}?asset=${encodeURIComponent(asset)}&network=${encodeURIComponent(network)}`
  );
  const entry = Array.isArray(balances) && balances[0] ? balances[0] : null;
  const bal = String(entry?.availableBalance ?? "0");

  return {
    asset: assetId,
    totalBalance: bal,
    availableBalance: bal,
    pendingBalance: "0",
    frozenBalance: "0",
  };
}

export async function activateAsset(vaultAccountId, assetId) {
  const { network } = resolveAsset(assetId);
  const wallets = await vaultRequest("POST", "/api/v1/wallets", {
    externalUserId: String(vaultAccountId),
    networks: [network],
  });
  const wallet = Array.isArray(wallets)
    ? wallets.find((w) => w.network === network) || wallets[0]
    : wallets;
  return {
    id: String(vaultAccountId),
    assetId,
    address: wallet?.address || "",
    legacyAddress: "",
    enterpriseAddress: "",
    tag: "",
    bip44AddressIndex: 0,
    status: "ACTIVE",
  };
}

export async function getDepositAddresses(vaultAccountId, assetId) {
  const { network } = resolveAsset(assetId);
  const userId = encodeURIComponent(String(vaultAccountId));
  let wallet;
  try {
    wallet = await vaultRequest("GET", `/api/v1/wallets/${userId}/${encodeURIComponent(network)}`);
  } catch (err) {
    if (err.response?.status === 404) {
      const created = await vaultRequest("POST", "/api/v1/wallets", {
        externalUserId: String(vaultAccountId),
        networks: [network],
      });
      wallet = Array.isArray(created) ? created[0] : created;
    } else {
      throw err;
    }
  }

  return [
    {
      assetId,
      address: wallet?.address || "",
      tag: "",
      bip44AddressIndex: 0,
    },
  ];
}

export async function getVaultAsset(vaultAccountId, assetId) {
  const bal = await getVaultBalance(vaultAccountId, assetId);
  return {
    id: assetId,
    total: bal.totalBalance,
    balance: bal.totalBalance,
    available: bal.availableBalance,
    pending: "0",
    frozen: "0",
    lockedAmount: "0",
  };
}

export async function transferVaultToVault(fromVaultId, toVaultId, assetId, amount) {
  if (String(toVaultId) === String(OMNIBUS_VAULT_ID)) {
    return sweepToOmnibus(fromVaultId, assetId, amount);
  }
  return {
    id: uuidv4(),
    status: "COMPLETED",
    note: "Custody Vault pooled omnibus architecture",
  };
}

export async function createWithdrawal(vaultAccountId, assetId, amount, destinationAddress) {
  const { asset, network } = resolveAsset(assetId);
  const srcId = String(vaultAccountId || "");
  const isOmnibus =
    srcId === String(OMNIBUS_VAULT_ID) ||
    srcId.toLowerCase() === "omnibus" ||
    srcId === "00000000-0000-0000-0000-000000000001";

  const wd = isOmnibus
    ? await vaultRequest(
        "POST",
        "/api/v1/admin/omnibus-withdrawal",
        { asset, network, destinationAddress, grossAmount: String(amount) },
        CUSTODY_ADMIN_API_KEY
      )
    : await vaultRequest("POST", "/api/v1/withdrawals", {
        externalUserId: srcId,
        asset,
        network,
        destinationAddress,
        grossAmount: String(amount),
      });

  return {
    id: wd.id,
    status: wd.status,
    txHash: wd.txHash || null,
  };
}

export async function getTransactionStatus(transactionId) {
  try {
    const wd = await vaultRequest("GET", `/api/v1/withdrawals/${encodeURIComponent(transactionId)}`);
    return {
      status: wd.status,
      subStatus: wd.failureReason || (wd.status === "COMPLETED" ? "CONFIRMED" : null),
      txHash: wd.txHash || null,
    };
  } catch (err) {
    if (err.response?.status === 404) {
      const dep = await vaultRequest("GET", `/api/v1/deposits/tx/${encodeURIComponent(transactionId)}`);
      return {
        status: dep.status,
        subStatus: dep.status === "COMPLETED" ? "CONFIRMED" : null,
        txHash: dep.txHash || null,
      };
    }
    throw err;
  }
}

export async function sweepToOmnibus(fromVaultId, assetId, _amount) {
  const { network } = resolveAsset(assetId);
  const result = await vaultRequest(
    "POST",
    "/api/v1/admin/sweep",
    { externalUserId: String(fromVaultId), network },
    CUSTODY_ADMIN_API_KEY
  );
  return {
    id: uuidv4(),
    status: "COMPLETED",
    txHash: result?.txHash || null,
  };
}

export async function sweepAndGetStatus(fromVaultId, assetId, amount) {
  const tx = await sweepToOmnibus(fromVaultId, assetId, amount);
  return {
    transaction: tx,
    status: "COMPLETED",
    subStatus: "CONFIRMED",
    txHash: tx.txHash || null,
  };
}

export async function createWithdrawalFromOmnibus(assetId, amount, destinationAddress) {
  return createWithdrawal(OMNIBUS_VAULT_ID, assetId, amount, destinationAddress);
}

export async function withdrawalVaultOmnibus(toVaultId, assetId, amount) {
  return transferVaultToVault(OMNIBUS_VAULT_ID, toVaultId, assetId, amount);
}

export async function detectEnvironment() {
  return {
    detectedEnv: "mainnet",
    totalAssets: SUPPORTED_FB_IDS.length,
    assetIds: SUPPORTED_FB_IDS,
  };
}

export async function autoSweepVault(vaultAccountId) {
  const vault = await getVault(vaultAccountId);
  const sweeps = [];
  for (const a of vault.assets || []) {
    if (parseFloat(a.available || "0") > 0) {
      const tx = await sweepToOmnibus(vaultAccountId, a.id, a.available);
      sweeps.push({ asset: a.id, amount: parseFloat(a.available), transactionId: tx.id });
    }
  }
  return { success: true, sweeps };
}

export async function getTransactionHistory({ vaultId = null, limit = 100, status = null, assetId = null } = {}) {
  if (!vaultId) return [];
  const userId = encodeURIComponent(String(vaultId));
  const [deposits, withdrawals] = await Promise.all([
    vaultRequest("GET", `/api/v1/deposits/${userId}?page=1&limit=${limit}`).catch(() => []),
    vaultRequest("GET", `/api/v1/withdrawals?externalUserId=${userId}&page=1&limit=${limit}`).catch(() => []),
  ]);

  const list = [];
  for (const d of Array.isArray(deposits) ? deposits : []) {
    const fbId = toFireblocksAssetId(d.asset, d.network);
    list.push({
      transactionId: d.id,
      assetId: fbId,
      amount: d.amount,
      status: d.status,
      operation: "TRANSFER",
      subStatus: d.status === "COMPLETED" ? "CONFIRMED" : null,
      txHash: d.txHash || null,
      blockHash: null,
      blockHeight: null,
      confirmations: d.confirmations || 0,
      createdAt: d.createdAt,
      lastUpdated: d.updatedAt || d.createdAt,
      source: { type: "UNKNOWN", id: "", name: "", address: null },
      destination: { type: "VAULT_ACCOUNT", id: String(vaultId), name: String(vaultId), address: null },
      fee: null,
      networkFee: null,
    });
  }
  for (const w of Array.isArray(withdrawals) ? withdrawals : []) {
    const fbId = toFireblocksAssetId(w.asset, w.network);
    list.push({
      transactionId: w.id,
      assetId: fbId,
      amount: w.netAmountSent || w.grossAmount,
      status: w.status,
      operation: "TRANSFER",
      subStatus: w.failureReason || (w.status === "COMPLETED" ? "CONFIRMED" : null),
      txHash: w.txHash || null,
      blockHash: null,
      blockHeight: null,
      confirmations: 0,
      createdAt: w.requestedAt,
      lastUpdated: w.completedAt || w.requestedAt,
      source: { type: "VAULT_ACCOUNT", id: String(vaultId), name: String(vaultId), address: null },
      destination: { type: "ONE_TIME_ADDRESS", id: "", name: w.destinationAddress, address: w.destinationAddress },
      fee: w.feeCharged || null,
      networkFee: null,
    });
  }

  return list.filter((tx) => {
    if (status && tx.status !== status) return false;
    if (assetId && tx.assetId.toUpperCase() !== String(assetId).toUpperCase()) return false;
    return true;
  });
}

export async function getTotalSentToOmnibus(fromVaultId, assetId = null) {
  const transfers = await vaultRequest("GET", "/api/v1/deposits/internal-transfers").catch(() => []);
  const matched = (Array.isArray(transfers) ? transfers : []).filter((t) => {
    if (t.transfer_type !== "SWEEP" || t.status !== "COMPLETED") return false;
    if (assetId && toFireblocksAssetId(t.asset, t.network) !== String(assetId).toUpperCase()) return false;
    return true;
  });

  const totalSent = matched.reduce((sum, t) => sum + parseFloat(t.amount || "0"), 0);
  return {
    fromVaultId,
    toOmnibus: OMNIBUS_VAULT_ID,
    asset: assetId || "ALL",
    totalSent,
    transactionCount: matched.length,
    transactions: matched.map((t) => ({
      transactionId: t.id,
      asset: toFireblocksAssetId(t.asset, t.network),
      amount: t.amount,
      txHash: t.tx_hash,
      createdAt: t.created_at,
    })),
  };
}

export async function getVaultOmnibusSummary(vaultId, assetId = null) {
  const sent = await getTotalSentToOmnibus(vaultId, assetId);
  return {
    vaultId,
    omnibusVaultId: OMNIBUS_VAULT_ID,
    asset: assetId || "ALL",
    totalSent: sent.totalSent,
    totalReceived: 0,
    netAmount: -sent.totalSent,
    sentCount: sent.transactionCount,
    receivedCount: 0,
  };
}

export async function getDepositTransactionHistory({ toVaultId = null, assetId = null, limit = 100 } = {}) {
  if (!toVaultId) return [];
  const deposits = await vaultRequest(
    "GET",
    `/api/v1/deposits/${encodeURIComponent(String(toVaultId))}?page=1&limit=${limit}`
  ).catch(() => []);

  return (Array.isArray(deposits) ? deposits : [])
    .filter((d) => !assetId || toFireblocksAssetId(d.asset, d.network) === String(assetId).toUpperCase())
    .map((d) => ({
      transactionId: d.id,
      asset: toFireblocksAssetId(d.asset, d.network),
      amount: d.amount,
      status: d.status,
      txHash: d.txHash,
      createdAt: d.createdAt,
      sender: { type: "EXTERNAL", address: null },
      receiver: { vaultId: String(toVaultId), vaultName: String(toVaultId), depositAddress: null },
    }));
}

export async function setAutoFuel(vaultAccountId, enabled = true) {
  return {
    success: true,
    vaultAccountId,
    autoFuel: enabled,
    data: { managedBy: "Custody Vault GasMonitor" },
  };
}

export async function getAssetDetails(assetId) {
  const { asset, network, fbId } = resolveAsset(assetId);
  return { id: fbId, legacyId: fbId, custodyAsset: asset, custodyNetwork: network };
}

export async function searchAssetVariants(symbol) {
  const upper = String(symbol || "").toUpperCase();
  return SUPPORTED_FB_IDS
    .filter((id) => id === upper || id.startsWith(`${upper}_`))
    .map((id) => {
      const { network } = resolveAsset(id);
      return { assetId: id, name: id, type: "Supported", nativeAsset: network, contractAddress: null, decimals: null };
    });
}

export async function scanVaultForSymbol(vaultAccountId, symbol) {
  const vault = await getVault(vaultAccountId);
  const upper = String(symbol || "").toUpperCase();
  return (vault.assets || [])
    .filter((a) => a.id === upper || a.id.startsWith(`${upper}_`))
    .map((a) => ({
      assetId: a.id,
      total: a.total,
      available: a.available,
      hasFunds: parseFloat(a.total || "0") > 0,
    }));
}

console.log(`checkkkk=>mainnet (Custody Vault Bridge: ${CUSTODY_VAULT_URL})`);
