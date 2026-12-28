/**
 * GENERATED FILE - DO NOT EDIT.
 *
 * Source: schemas/events/amana_escrow.events.json
 * Regenerate: node scripts/codegen-events.mjs
 */

/** Event schema version this file was generated from. */
export const EVENT_SCHEMA_VERSION = 1;

/** Every event the contract emits. */
export enum GeneratedEventType {
  Initialized = "Initialized",
  TradeCreated = "TradeCreated",
  TradeFunded = "TradeFunded",
  TradeCancelled = "TradeCancelled",
  TradeCancelledByBuyer = "TradeCancelledByBuyer",
  ContractUpgraded = "ContractUpgraded",
  DeliveryConfirmed = "DeliveryConfirmed",
  FundsReleased = "FundsReleased",
  MilestonesAllocated = "MilestonesAllocated",
  MilestoneReleased = "MilestoneReleased",
  MilestoneSettled = "MilestoneSettled",
  DisputeResolved = "DisputeResolved",
  EvidenceSubmitted = "EvidenceSubmitted",
  DisputeInitiated = "DisputeInitiated",
  VideoProofSubmitted = "VideoProofSubmitted",
  TradeExpired = "TradeExpired",
  DeadlineExtended = "DeadlineExtended",
  ManifestSubmitted = "ManifestSubmitted",
  MediatorAdded = "MediatorAdded",
  MediatorRemoved = "MediatorRemoved",
  FeeRateUpdated = "FeeRateUpdated",
  FeesWithdrawn = "FeesWithdrawn",
  PathPaymentInitiated = "PathPaymentInitiated",
  PathPaymentExecuted = "PathPaymentExecuted",
  AdminClawback = "AdminClawback",
  ClawbackExecuted = "ClawbackExecuted",
  TimelockOperationQueued = "TimelockOperationQueued",
  TimelockOperationExecuted = "TimelockOperationExecuted",
  TimelockOperationCancelled = "TimelockOperationCancelled",
  ContractUpgradeQueued = "ContractUpgradeQueued",
  AdminTransferProposed = "AdminTransferProposed",
  AdminTransferAccepted = "AdminTransferAccepted",
  DisputeVoteCast = "DisputeVoteCast",
  DisputeQuorumResolved = "DisputeQuorumResolved",
  QuorumConfigUpdated = "QuorumConfigUpdated",
  MediatorWeightUpdated = "MediatorWeightUpdated",
  DeadlineExtensionBudget = "DeadlineExtensionBudget",
  ExtensionPolicyUpdated = "ExtensionPolicyUpdated",
  SellerDeliveryConfirmed = "SellerDeliveryConfirmed",
  BuyerDeliveryAccepted = "BuyerDeliveryAccepted",
  DisputeResponded = "DisputeResponded",
  DisputeResponseWindowSet = "DisputeResponseWindowSet",
  DecisionReason = "DecisionReason",
  ConflictDeclared = "ConflictDeclared",
  DisputePolicyUpdated = "DisputePolicyUpdated",
  CooperativeMember = "CooperativeMember",
  ParticipantReplaced = "ParticipantReplaced",
  SettlementReceipt = "SettlementReceipt",
  MilestoneAmendmentProposed = "MilestoneAmendmentProposed",
  MilestonesAmended = "MilestonesAmended",
  MilestoneProposalCancelled = "MilestoneProposalCancelled",
  ContractPaused = "ContractPaused",
  ContractUnpaused = "ContractUnpaused",
  AssetPauseChanged = "AssetPauseChanged",
  DisputeWithdrawn = "DisputeWithdrawn",
  RefundSplitProposed = "RefundSplitProposed",
  RefundSplitSettled = "RefundSplitSettled",
  RefundSplitCancelled = "RefundSplitCancelled",
}

/**
 * First topic symbol -> event type.
 *
 * The decoder dispatches on this. Hand-written before, it drifted from
 * the contract's actual topics; it is now generated from the schema.
 */
export const TOPIC_TO_EVENT_TYPE: Readonly<Record<string, GeneratedEventType>> = {
  "amana": GeneratedEventType.Initialized,
  "TRDCRT": GeneratedEventType.TradeCreated,
  "TRDFND": GeneratedEventType.TradeFunded,
  "TRDCAN": GeneratedEventType.TradeCancelled,
  "TCNBYR": GeneratedEventType.TradeCancelledByBuyer,
  "UPGRAD": GeneratedEventType.ContractUpgraded,
  "DELCNF": GeneratedEventType.DeliveryConfirmed,
  "RELSD": GeneratedEventType.FundsReleased,
  "MSALLOC": GeneratedEventType.MilestonesAllocated,
  "MSRLS": GeneratedEventType.MilestoneReleased,
  "MSPSTL": GeneratedEventType.MilestoneSettled,
  "DISRES": GeneratedEventType.DisputeResolved,
  "EVDSUB": GeneratedEventType.EvidenceSubmitted,
  "DISINI": GeneratedEventType.DisputeInitiated,
  "VIDPRF": GeneratedEventType.VideoProofSubmitted,
  "TRDEXP": GeneratedEventType.TradeExpired,
  "DEDEXT": GeneratedEventType.DeadlineExtended,
  "MNFST": GeneratedEventType.ManifestSubmitted,
  "MEDADD": GeneratedEventType.MediatorAdded,
  "MEDREM": GeneratedEventType.MediatorRemoved,
  "FEEUPD": GeneratedEventType.FeeRateUpdated,
  "FEEWTH": GeneratedEventType.FeesWithdrawn,
  "PTHINT": GeneratedEventType.PathPaymentInitiated,
  "PTHPAY": GeneratedEventType.PathPaymentExecuted,
  "ADMCLW": GeneratedEventType.AdminClawback,
  "CLWBCK": GeneratedEventType.ClawbackExecuted,
  "TLKQUE": GeneratedEventType.TimelockOperationQueued,
  "TLKEXE": GeneratedEventType.TimelockOperationExecuted,
  "TLKCAN": GeneratedEventType.TimelockOperationCancelled,
  "UPGQUE": GeneratedEventType.ContractUpgradeQueued,
  "ADMPRP": GeneratedEventType.AdminTransferProposed,
  "ADMACC": GeneratedEventType.AdminTransferAccepted,
  "DVOTE": GeneratedEventType.DisputeVoteCast,
  "DQURES": GeneratedEventType.DisputeQuorumResolved,
  "QURCFG": GeneratedEventType.QuorumConfigUpdated,
  "MEDWGT": GeneratedEventType.MediatorWeightUpdated,
  "DEDBGT": GeneratedEventType.DeadlineExtensionBudget,
  "EXTPOL": GeneratedEventType.ExtensionPolicyUpdated,
  "SLRCNF": GeneratedEventType.SellerDeliveryConfirmed,
  "BYRACC": GeneratedEventType.BuyerDeliveryAccepted,
  "DSPRSP": GeneratedEventType.DisputeResponded,
  "RSPWIN": GeneratedEventType.DisputeResponseWindowSet,
  "MEDRSN": GeneratedEventType.DecisionReason,
  "CNFDCL": GeneratedEventType.ConflictDeclared,
  "DSPPOL": GeneratedEventType.DisputePolicyUpdated,
  "COOPMB": GeneratedEventType.CooperativeMember,
  "PTCHG": GeneratedEventType.ParticipantReplaced,
  "SETRCP": GeneratedEventType.SettlementReceipt,
  "MSPROP": GeneratedEventType.MilestoneAmendmentProposed,
  "MSAMND": GeneratedEventType.MilestonesAmended,
  "MSCNCL": GeneratedEventType.MilestoneProposalCancelled,
  "CTPAUS": GeneratedEventType.ContractPaused,
  "CTUNPS": GeneratedEventType.ContractUnpaused,
  "ASTPAU": GeneratedEventType.AssetPauseChanged,
  "DSPWDR": GeneratedEventType.DisputeWithdrawn,
  "RFSPRP": GeneratedEventType.RefundSplitProposed,
  "RFSSTL": GeneratedEventType.RefundSplitSettled,
  "RFSCNL": GeneratedEventType.RefundSplitCancelled,
};

/** Full topic tuple each event is published under. */
export const EVENT_TOPICS: Readonly<Record<GeneratedEventType, readonly string[]>> = {
  [GeneratedEventType.Initialized]: ["amana", "initialized"],
  [GeneratedEventType.TradeCreated]: ["TRDCRT"],
  [GeneratedEventType.TradeFunded]: ["TRDFND"],
  [GeneratedEventType.TradeCancelled]: ["TRDCAN"],
  [GeneratedEventType.TradeCancelledByBuyer]: ["TCNBYR"],
  [GeneratedEventType.ContractUpgraded]: ["UPGRAD"],
  [GeneratedEventType.DeliveryConfirmed]: ["DELCNF"],
  [GeneratedEventType.FundsReleased]: ["RELSD"],
  [GeneratedEventType.MilestonesAllocated]: ["MSALLOC"],
  [GeneratedEventType.MilestoneReleased]: ["MSRLS"],
  [GeneratedEventType.MilestoneSettled]: ["MSPSTL"],
  [GeneratedEventType.DisputeResolved]: ["DISRES"],
  [GeneratedEventType.EvidenceSubmitted]: ["EVDSUB"],
  [GeneratedEventType.DisputeInitiated]: ["DISINI"],
  [GeneratedEventType.VideoProofSubmitted]: ["VIDPRF"],
  [GeneratedEventType.TradeExpired]: ["TRDEXP"],
  [GeneratedEventType.DeadlineExtended]: ["DEDEXT"],
  [GeneratedEventType.ManifestSubmitted]: ["MNFST"],
  [GeneratedEventType.MediatorAdded]: ["MEDADD"],
  [GeneratedEventType.MediatorRemoved]: ["MEDREM"],
  [GeneratedEventType.FeeRateUpdated]: ["FEEUPD"],
  [GeneratedEventType.FeesWithdrawn]: ["FEEWTH"],
  [GeneratedEventType.PathPaymentInitiated]: ["PTHINT"],
  [GeneratedEventType.PathPaymentExecuted]: ["PTHPAY"],
  [GeneratedEventType.AdminClawback]: ["ADMCLW"],
  [GeneratedEventType.ClawbackExecuted]: ["CLWBCK"],
  [GeneratedEventType.TimelockOperationQueued]: ["TLKQUE"],
  [GeneratedEventType.TimelockOperationExecuted]: ["TLKEXE"],
  [GeneratedEventType.TimelockOperationCancelled]: ["TLKCAN"],
  [GeneratedEventType.ContractUpgradeQueued]: ["UPGQUE"],
  [GeneratedEventType.AdminTransferProposed]: ["ADMPRP"],
  [GeneratedEventType.AdminTransferAccepted]: ["ADMACC"],
  [GeneratedEventType.DisputeVoteCast]: ["DVOTE"],
  [GeneratedEventType.DisputeQuorumResolved]: ["DQURES"],
  [GeneratedEventType.QuorumConfigUpdated]: ["QURCFG"],
  [GeneratedEventType.MediatorWeightUpdated]: ["MEDWGT"],
  [GeneratedEventType.DeadlineExtensionBudget]: ["DEDBGT"],
  [GeneratedEventType.ExtensionPolicyUpdated]: ["EXTPOL"],
  [GeneratedEventType.SellerDeliveryConfirmed]: ["SLRCNF"],
  [GeneratedEventType.BuyerDeliveryAccepted]: ["BYRACC"],
  [GeneratedEventType.DisputeResponded]: ["DSPRSP"],
  [GeneratedEventType.DisputeResponseWindowSet]: ["RSPWIN"],
  [GeneratedEventType.DecisionReason]: ["MEDRSN"],
  [GeneratedEventType.ConflictDeclared]: ["CNFDCL"],
  [GeneratedEventType.DisputePolicyUpdated]: ["DSPPOL"],
  [GeneratedEventType.CooperativeMember]: ["COOPMB"],
  [GeneratedEventType.ParticipantReplaced]: ["PTCHG"],
  [GeneratedEventType.SettlementReceipt]: ["SETRCP"],
  [GeneratedEventType.MilestoneAmendmentProposed]: ["MSPROP"],
  [GeneratedEventType.MilestonesAmended]: ["MSAMND"],
  [GeneratedEventType.MilestoneProposalCancelled]: ["MSCNCL"],
  [GeneratedEventType.ContractPaused]: ["CTPAUS"],
  [GeneratedEventType.ContractUnpaused]: ["CTUNPS"],
  [GeneratedEventType.AssetPauseChanged]: ["ASTPAU"],
  [GeneratedEventType.DisputeWithdrawn]: ["DSPWDR"],
  [GeneratedEventType.RefundSplitProposed]: ["RFSPRP"],
  [GeneratedEventType.RefundSplitSettled]: ["RFSSTL"],
  [GeneratedEventType.RefundSplitCancelled]: ["RFSCNL"],
};

/** Field names of each event, in declaration order. */
export const EVENT_FIELDS: Readonly<Record<GeneratedEventType, readonly string[]>> = {
  [GeneratedEventType.Initialized]: ["admin", "fee_bps", "timestamp"],
  [GeneratedEventType.TradeCreated]: ["trade_id", "buyer", "seller", "amount"],
  [GeneratedEventType.TradeFunded]: ["trade_id", "amount"],
  [GeneratedEventType.TradeCancelled]: ["trade_id", "refund_amount", "caller", "timestamp"],
  [GeneratedEventType.TradeCancelledByBuyer]: ["trade_id", "buyer"],
  [GeneratedEventType.ContractUpgraded]: ["admin", "new_wasm_hash"],
  [GeneratedEventType.DeliveryConfirmed]: ["trade_id", "delivered_at"],
  [GeneratedEventType.FundsReleased]: ["trade_id", "seller_amount", "fee_amount"],
  [GeneratedEventType.MilestonesAllocated]: ["trade_id", "milestone_count", "total_amount"],
  [GeneratedEventType.MilestoneReleased]: ["trade_id", "milestone_index", "seller_amount", "fee_amount"],
  [GeneratedEventType.MilestoneSettled]: ["trade_id", "milestone_index", "delivered_amount", "seller_payout", "fee_amount", "buyer_refund"],
  [GeneratedEventType.DisputeResolved]: ["trade_id", "seller_payout", "buyer_refund", "mediator"],
  [GeneratedEventType.EvidenceSubmitted]: ["trade_id", "submitter", "evidence_hash"],
  [GeneratedEventType.DisputeInitiated]: ["trade_id", "initiator", "reason_hash"],
  [GeneratedEventType.VideoProofSubmitted]: ["trade_id", "submitter", "ipfs_cid", "timestamp"],
  [GeneratedEventType.TradeExpired]: ["trade_id", "refund_amount", "caller"],
  [GeneratedEventType.DeadlineExtended]: ["trade_id", "old_deadline", "new_deadline"],
  [GeneratedEventType.ManifestSubmitted]: ["trade_id", "seller", "driver_name_hash", "driver_id_hash", "timestamp"],
  [GeneratedEventType.MediatorAdded]: ["mediator"],
  [GeneratedEventType.MediatorRemoved]: ["mediator"],
  [GeneratedEventType.FeeRateUpdated]: ["old_fee_bps", "new_fee_bps"],
  [GeneratedEventType.FeesWithdrawn]: ["amount", "destination"],
  [GeneratedEventType.PathPaymentInitiated]: ["trade_id", "buyer", "source_token", "source_amount", "dest_min", "path"],
  [GeneratedEventType.PathPaymentExecuted]: ["trade_id", "buyer", "source_token", "source_amount", "dest_token", "dest_amount"],
  [GeneratedEventType.AdminClawback]: ["trade_id", "amount", "admin", "timestamp"],
  [GeneratedEventType.ClawbackExecuted]: ["trade_id", "clawback_amount", "remaining_amount", "destination", "admin", "schema_version"],
  [GeneratedEventType.TimelockOperationQueued]: ["operation_id", "operation_type", "queued_at", "execute_after", "admin"],
  [GeneratedEventType.TimelockOperationExecuted]: ["operation_id", "executed_at"],
  [GeneratedEventType.TimelockOperationCancelled]: ["operation_id", "cancelled_at", "admin"],
  [GeneratedEventType.ContractUpgradeQueued]: ["operation_id", "new_wasm_hash", "queued_at", "execute_after"],
  [GeneratedEventType.AdminTransferProposed]: ["current_admin", "pending_admin"],
  [GeneratedEventType.AdminTransferAccepted]: ["old_admin", "new_admin"],
  [GeneratedEventType.DisputeVoteCast]: ["trade_id", "mediator", "seller_gets_bps", "weight", "rationale_hash", "outcome_weight", "weight_to_quorum", "voted_at", "schema_version"],
  [GeneratedEventType.DisputeQuorumResolved]: ["trade_id", "seller_gets_bps", "outcome", "winning_weight", "total_weight", "vote_count", "schema_version"],
  [GeneratedEventType.QuorumConfigUpdated]: ["enabled", "value_threshold", "required_weight", "vote_window_secs", "fallback_min_weight", "schema_version"],
  [GeneratedEventType.MediatorWeightUpdated]: ["mediator", "weight", "schema_version"],
  [GeneratedEventType.DeadlineExtensionBudget]: ["trade_id", "extensions_used", "extensions_remaining", "original_deadline", "extended_by_secs", "extension_secs_remaining", "schema_version"],
  [GeneratedEventType.ExtensionPolicyUpdated]: ["max_extensions", "max_total_extension_secs", "schema_version"],
  [GeneratedEventType.SellerDeliveryConfirmed]: ["trade_id", "seller", "delivery_hash", "confirmed_at", "schema_version"],
  [GeneratedEventType.BuyerDeliveryAccepted]: ["trade_id", "buyer", "delivery_hash", "accepted_at", "schema_version"],
  [GeneratedEventType.DisputeResponded]: ["trade_id", "respondent", "response_hash", "responded_at", "schema_version"],
  [GeneratedEventType.DisputeResponseWindowSet]: ["window_secs", "schema_version"],
  [GeneratedEventType.DecisionReason]: ["trade_id", "mediator", "seller_gets_bps", "reason_hash", "decided_at", "schema_version"],
  [GeneratedEventType.ConflictDeclared]: ["trade_id", "mediator", "has_conflict", "declared_at", "schema_version"],
  [GeneratedEventType.DisputePolicyUpdated]: ["require_reason", "require_declaration", "schema_version"],
  [GeneratedEventType.CooperativeMember]: ["cooperative", "member", "approved", "schema_version"],
  [GeneratedEventType.ParticipantReplaced]: ["trade_id", "previous", "buyer", "seller", "schema_version"],
  [GeneratedEventType.SettlementReceipt]: ["trade_id", "outcome", "token", "seller_amount", "buyer_refund", "fee_amount", "clawed_back", "total_amount", "settled_at", "schema_version"],
  [GeneratedEventType.MilestoneAmendmentProposed]: ["trade_id", "proposer", "milestones", "schema_version"],
  [GeneratedEventType.MilestonesAmended]: ["trade_id", "accepted_by", "milestones", "schema_version"],
  [GeneratedEventType.MilestoneProposalCancelled]: ["trade_id", "cancelled_by", "schema_version"],
  [GeneratedEventType.ContractPaused]: ["guardian", "reason", "paused_at", "schema_version"],
  [GeneratedEventType.ContractUnpaused]: ["guardian", "unpaused_at", "schema_version"],
  [GeneratedEventType.AssetPauseChanged]: ["asset", "guardian", "paused", "changed_at", "schema_version"],
  [GeneratedEventType.DisputeWithdrawn]: ["trade_id", "withdrawn_by", "withdrawn_at", "schema_version"],
  [GeneratedEventType.RefundSplitProposed]: ["trade_id", "proposer", "buyer_refund", "unpaid_amount", "schema_version"],
  [GeneratedEventType.RefundSplitSettled]: ["trade_id", "accepted_by", "buyer_refund", "seller_amount", "fee_amount", "schema_version"],
  [GeneratedEventType.RefundSplitCancelled]: ["trade_id", "cancelled_by", "schema_version"],
};

/** Payload of the `amana/initialized` event. */
export interface InitializedPayload {
  admin: string;
  fee_bps: number;
  timestamp: bigint;
}

/** Payload of the `TRDCRT` event. */
export interface TradeCreatedPayload {
  trade_id: bigint;
  buyer: string;
  seller: string;
  amount: bigint;
}

/** Payload of the `TRDFND` event. */
export interface TradeFundedPayload {
  trade_id: bigint;
  amount: bigint;
}

/** Payload of the `TRDCAN` event. */
export interface TradeCancelledPayload {
  trade_id: bigint;
  refund_amount: bigint;
  caller: string;
  timestamp: bigint;
}

/** Payload of the `TCNBYR` event. */
export interface TradeCancelledByBuyerPayload {
  trade_id: bigint;
  buyer: string;
}

/** Payload of the `UPGRAD` event. */
export interface ContractUpgradedPayload {
  admin: string;
  new_wasm_hash: string;
}

/** Payload of the `DELCNF` event. */
export interface DeliveryConfirmedPayload {
  trade_id: bigint;
  delivered_at: bigint;
}

/** Payload of the `RELSD` event. */
export interface FundsReleasedPayload {
  trade_id: bigint;
  seller_amount: bigint;
  fee_amount: bigint;
}

/** Payload of the `MSALLOC` event. */
export interface MilestonesAllocatedPayload {
  trade_id: bigint;
  milestone_count: number;
  total_amount: bigint;
}

/** Payload of the `MSRLS` event. */
export interface MilestoneReleasedPayload {
  trade_id: bigint;
  milestone_index: number;
  seller_amount: bigint;
  fee_amount: bigint;
}

/** Payload of the `MSPSTL` event. */
export interface MilestoneSettledPayload {
  trade_id: bigint;
  milestone_index: number;
  delivered_amount: bigint;
  seller_payout: bigint;
  fee_amount: bigint;
  buyer_refund: bigint;
}

/** Payload of the `DISRES` event. */
export interface DisputeResolvedPayload {
  trade_id: bigint;
  seller_payout: bigint;
  buyer_refund: bigint;
  mediator: string;
}

/** Payload of the `EVDSUB` event. */
export interface EvidenceSubmittedPayload {
  trade_id: bigint;
  submitter: string;
  evidence_hash: string;
}

/** Payload of the `DISINI` event. */
export interface DisputeInitiatedPayload {
  trade_id: bigint;
  initiator: string;
  reason_hash: string;
}

/** Payload of the `VIDPRF` event. */
export interface VideoProofSubmittedPayload {
  trade_id: bigint;
  submitter: string;
  ipfs_cid: string;
  timestamp: bigint;
}

/** Payload of the `TRDEXP` event. */
export interface TradeExpiredPayload {
  trade_id: bigint;
  refund_amount: bigint;
  caller: string;
}

/** Payload of the `DEDEXT` event. */
export interface DeadlineExtendedPayload {
  trade_id: bigint;
  old_deadline: bigint;
  new_deadline: bigint;
}

/** Payload of the `MNFST` event. */
export interface ManifestSubmittedPayload {
  trade_id: bigint;
  seller: string;
  driver_name_hash: string;
  driver_id_hash: string;
  timestamp: bigint;
}

/** Payload of the `MEDADD` event. */
export interface MediatorAddedPayload {
  mediator: string;
}

/** Payload of the `MEDREM` event. */
export interface MediatorRemovedPayload {
  mediator: string;
}

/** Payload of the `FEEUPD` event. */
export interface FeeRateUpdatedPayload {
  old_fee_bps: number;
  new_fee_bps: number;
}

/** Payload of the `FEEWTH` event. */
export interface FeesWithdrawnPayload {
  amount: bigint;
  destination: string;
}

/** Payload of the `PTHINT` event. */
export interface PathPaymentInitiatedPayload {
  trade_id: bigint;
  buyer: string;
  source_token: string;
  source_amount: bigint;
  dest_min: bigint;
  path: string[];
}

/** Payload of the `PTHPAY` event. */
export interface PathPaymentExecutedPayload {
  trade_id: bigint;
  buyer: string;
  source_token: string;
  source_amount: bigint;
  dest_token: string;
  dest_amount: bigint;
}

/** Payload of the `ADMCLW` event. */
export interface AdminClawbackPayload {
  trade_id: bigint;
  amount: bigint;
  admin: string;
  timestamp: bigint;
}

/** Payload of the `CLWBCK` event. */
export interface ClawbackExecutedPayload {
  trade_id: bigint;
  clawback_amount: bigint;
  remaining_amount: bigint;
  destination: string;
  admin: string;
  schema_version: number;
}

/** Payload of the `TLKQUE` event. */
export interface TimelockOperationQueuedPayload {
  operation_id: bigint;
  operation_type: string;
  queued_at: bigint;
  execute_after: bigint;
  admin: string;
}

/** Payload of the `TLKEXE` event. */
export interface TimelockOperationExecutedPayload {
  operation_id: bigint;
  executed_at: bigint;
}

/** Payload of the `TLKCAN` event. */
export interface TimelockOperationCancelledPayload {
  operation_id: bigint;
  cancelled_at: bigint;
  admin: string;
}

/** Payload of the `UPGQUE` event. */
export interface ContractUpgradeQueuedPayload {
  operation_id: bigint;
  new_wasm_hash: string;
  queued_at: bigint;
  execute_after: bigint;
}

/** Payload of the `ADMPRP` event. */
export interface AdminTransferProposedPayload {
  current_admin: string;
  pending_admin: string;
}

/** Payload of the `ADMACC` event. */
export interface AdminTransferAcceptedPayload {
  old_admin: string;
  new_admin: string;
}

/** Payload of the `DVOTE` event. */
export interface DisputeVoteCastPayload {
  trade_id: bigint;
  mediator: string;
  seller_gets_bps: number;
  weight: number;
  rationale_hash: string;
  outcome_weight: number;
  weight_to_quorum: number;
  voted_at: bigint;
  schema_version: number;
}

/** Payload of the `DQURES` event. */
export interface DisputeQuorumResolvedPayload {
  trade_id: bigint;
  seller_gets_bps: number;
  outcome: string;
  winning_weight: number;
  total_weight: number;
  vote_count: number;
  schema_version: number;
}

/** Payload of the `QURCFG` event. */
export interface QuorumConfigUpdatedPayload {
  enabled: boolean;
  value_threshold: bigint;
  required_weight: number;
  vote_window_secs: bigint;
  fallback_min_weight: number;
  schema_version: number;
}

/** Payload of the `MEDWGT` event. */
export interface MediatorWeightUpdatedPayload {
  mediator: string;
  weight: number;
  schema_version: number;
}

/** Payload of the `DEDBGT` event. */
export interface DeadlineExtensionBudgetPayload {
  trade_id: bigint;
  extensions_used: number;
  extensions_remaining: number;
  original_deadline: bigint;
  extended_by_secs: bigint;
  extension_secs_remaining: bigint;
  schema_version: number;
}

/** Payload of the `EXTPOL` event. */
export interface ExtensionPolicyUpdatedPayload {
  max_extensions: number;
  max_total_extension_secs: bigint;
  schema_version: number;
}

/** Payload of the `SLRCNF` event. */
export interface SellerDeliveryConfirmedPayload {
  trade_id: bigint;
  seller: string;
  delivery_hash: string;
  confirmed_at: bigint;
  schema_version: number;
}

/** Payload of the `BYRACC` event. */
export interface BuyerDeliveryAcceptedPayload {
  trade_id: bigint;
  buyer: string;
  delivery_hash: string;
  accepted_at: bigint;
  schema_version: number;
}

/** Payload of the `DSPRSP` event. */
export interface DisputeRespondedPayload {
  trade_id: bigint;
  respondent: string;
  response_hash: string;
  responded_at: bigint;
  schema_version: number;
}

/** Payload of the `RSPWIN` event. */
export interface DisputeResponseWindowSetPayload {
  window_secs: bigint;
  schema_version: number;
}

/** Payload of the `MEDRSN` event. */
export interface DecisionReasonPayload {
  trade_id: bigint;
  mediator: string;
  seller_gets_bps: number;
  reason_hash: string;
  decided_at: bigint;
  schema_version: number;
}

/** Payload of the `CNFDCL` event. */
export interface ConflictDeclaredPayload {
  trade_id: bigint;
  mediator: string;
  has_conflict: boolean;
  declared_at: bigint;
  schema_version: number;
}

/** Payload of the `DSPPOL` event. */
export interface DisputePolicyUpdatedPayload {
  require_reason: boolean;
  require_declaration: boolean;
  schema_version: number;
}

/** Payload of the `COOPMB` event. */
export interface CooperativeMemberPayload {
  cooperative: string;
  member: string;
  approved: boolean;
  schema_version: number;
}

/** Payload of the `PTCHG` event. */
export interface ParticipantReplacedPayload {
  trade_id: bigint;
  previous: string;
  buyer: string;
  seller: string;
  schema_version: number;
}

/** Payload of the `SETRCP` event. */
export interface SettlementReceiptPayload {
  trade_id: bigint;
  outcome: string;
  token: string;
  seller_amount: bigint;
  buyer_refund: bigint;
  fee_amount: bigint;
  clawed_back: bigint;
  total_amount: bigint;
  settled_at: bigint;
  schema_version: number;
}

/** Payload of the `MSPROP` event. */
export interface MilestoneAmendmentProposedPayload {
  trade_id: bigint;
  proposer: string;
  milestones: bigint[];
  schema_version: number;
}

/** Payload of the `MSAMND` event. */
export interface MilestonesAmendedPayload {
  trade_id: bigint;
  accepted_by: string;
  milestones: bigint[];
  schema_version: number;
}

/** Payload of the `MSCNCL` event. */
export interface MilestoneProposalCancelledPayload {
  trade_id: bigint;
  cancelled_by: string;
  schema_version: number;
}

/** Payload of the `CTPAUS` event. */
export interface ContractPausedPayload {
  guardian: string;
  reason: string;
  paused_at: bigint;
  schema_version: number;
}

/** Payload of the `CTUNPS` event. */
export interface ContractUnpausedPayload {
  guardian: string;
  unpaused_at: bigint;
  schema_version: number;
}

/** Payload of the `ASTPAU` event. */
export interface AssetPauseChangedPayload {
  asset: string;
  guardian: string;
  paused: boolean;
  changed_at: bigint;
  schema_version: number;
}

/** Payload of the `DSPWDR` event. */
export interface DisputeWithdrawnPayload {
  trade_id: bigint;
  withdrawn_by: string;
  withdrawn_at: bigint;
  schema_version: number;
}

/** Payload of the `RFSPRP` event. */
export interface RefundSplitProposedPayload {
  trade_id: bigint;
  proposer: string;
  buyer_refund: bigint;
  unpaid_amount: bigint;
  schema_version: number;
}

/** Payload of the `RFSSTL` event. */
export interface RefundSplitSettledPayload {
  trade_id: bigint;
  accepted_by: string;
  buyer_refund: bigint;
  seller_amount: bigint;
  fee_amount: bigint;
  schema_version: number;
}

/** Payload of the `RFSCNL` event. */
export interface RefundSplitCancelledPayload {
  trade_id: bigint;
  cancelled_by: string;
  schema_version: number;
}

/** Payload type for a given event type. */
export interface EventPayloadMap {
  [GeneratedEventType.Initialized]: InitializedPayload;
  [GeneratedEventType.TradeCreated]: TradeCreatedPayload;
  [GeneratedEventType.TradeFunded]: TradeFundedPayload;
  [GeneratedEventType.TradeCancelled]: TradeCancelledPayload;
  [GeneratedEventType.TradeCancelledByBuyer]: TradeCancelledByBuyerPayload;
  [GeneratedEventType.ContractUpgraded]: ContractUpgradedPayload;
  [GeneratedEventType.DeliveryConfirmed]: DeliveryConfirmedPayload;
  [GeneratedEventType.FundsReleased]: FundsReleasedPayload;
  [GeneratedEventType.MilestonesAllocated]: MilestonesAllocatedPayload;
  [GeneratedEventType.MilestoneReleased]: MilestoneReleasedPayload;
  [GeneratedEventType.MilestoneSettled]: MilestoneSettledPayload;
  [GeneratedEventType.DisputeResolved]: DisputeResolvedPayload;
  [GeneratedEventType.EvidenceSubmitted]: EvidenceSubmittedPayload;
  [GeneratedEventType.DisputeInitiated]: DisputeInitiatedPayload;
  [GeneratedEventType.VideoProofSubmitted]: VideoProofSubmittedPayload;
  [GeneratedEventType.TradeExpired]: TradeExpiredPayload;
  [GeneratedEventType.DeadlineExtended]: DeadlineExtendedPayload;
  [GeneratedEventType.ManifestSubmitted]: ManifestSubmittedPayload;
  [GeneratedEventType.MediatorAdded]: MediatorAddedPayload;
  [GeneratedEventType.MediatorRemoved]: MediatorRemovedPayload;
  [GeneratedEventType.FeeRateUpdated]: FeeRateUpdatedPayload;
  [GeneratedEventType.FeesWithdrawn]: FeesWithdrawnPayload;
  [GeneratedEventType.PathPaymentInitiated]: PathPaymentInitiatedPayload;
  [GeneratedEventType.PathPaymentExecuted]: PathPaymentExecutedPayload;
  [GeneratedEventType.AdminClawback]: AdminClawbackPayload;
  [GeneratedEventType.ClawbackExecuted]: ClawbackExecutedPayload;
  [GeneratedEventType.TimelockOperationQueued]: TimelockOperationQueuedPayload;
  [GeneratedEventType.TimelockOperationExecuted]: TimelockOperationExecutedPayload;
  [GeneratedEventType.TimelockOperationCancelled]: TimelockOperationCancelledPayload;
  [GeneratedEventType.ContractUpgradeQueued]: ContractUpgradeQueuedPayload;
  [GeneratedEventType.AdminTransferProposed]: AdminTransferProposedPayload;
  [GeneratedEventType.AdminTransferAccepted]: AdminTransferAcceptedPayload;
  [GeneratedEventType.DisputeVoteCast]: DisputeVoteCastPayload;
  [GeneratedEventType.DisputeQuorumResolved]: DisputeQuorumResolvedPayload;
  [GeneratedEventType.QuorumConfigUpdated]: QuorumConfigUpdatedPayload;
  [GeneratedEventType.MediatorWeightUpdated]: MediatorWeightUpdatedPayload;
  [GeneratedEventType.DeadlineExtensionBudget]: DeadlineExtensionBudgetPayload;
  [GeneratedEventType.ExtensionPolicyUpdated]: ExtensionPolicyUpdatedPayload;
  [GeneratedEventType.SellerDeliveryConfirmed]: SellerDeliveryConfirmedPayload;
  [GeneratedEventType.BuyerDeliveryAccepted]: BuyerDeliveryAcceptedPayload;
  [GeneratedEventType.DisputeResponded]: DisputeRespondedPayload;
  [GeneratedEventType.DisputeResponseWindowSet]: DisputeResponseWindowSetPayload;
  [GeneratedEventType.DecisionReason]: DecisionReasonPayload;
  [GeneratedEventType.ConflictDeclared]: ConflictDeclaredPayload;
  [GeneratedEventType.DisputePolicyUpdated]: DisputePolicyUpdatedPayload;
  [GeneratedEventType.CooperativeMember]: CooperativeMemberPayload;
  [GeneratedEventType.ParticipantReplaced]: ParticipantReplacedPayload;
  [GeneratedEventType.SettlementReceipt]: SettlementReceiptPayload;
  [GeneratedEventType.MilestoneAmendmentProposed]: MilestoneAmendmentProposedPayload;
  [GeneratedEventType.MilestonesAmended]: MilestonesAmendedPayload;
  [GeneratedEventType.MilestoneProposalCancelled]: MilestoneProposalCancelledPayload;
  [GeneratedEventType.ContractPaused]: ContractPausedPayload;
  [GeneratedEventType.ContractUnpaused]: ContractUnpausedPayload;
  [GeneratedEventType.AssetPauseChanged]: AssetPauseChangedPayload;
  [GeneratedEventType.DisputeWithdrawn]: DisputeWithdrawnPayload;
  [GeneratedEventType.RefundSplitProposed]: RefundSplitProposedPayload;
  [GeneratedEventType.RefundSplitSettled]: RefundSplitSettledPayload;
  [GeneratedEventType.RefundSplitCancelled]: RefundSplitCancelledPayload;
}

/** Events that move a trade's status, and where they move it to. */
export const EVENT_TO_TRADE_STATUS: Readonly<Partial<Record<GeneratedEventType, string>>> = {
  [GeneratedEventType.TradeCreated]: "CREATED",
  [GeneratedEventType.TradeFunded]: "FUNDED",
  [GeneratedEventType.TradeCancelled]: "CANCELLED",
  [GeneratedEventType.DeliveryConfirmed]: "DELIVERED",
  [GeneratedEventType.FundsReleased]: "COMPLETED",
  [GeneratedEventType.MilestonesAllocated]: "CREATED",
  [GeneratedEventType.MilestoneReleased]: "DELIVERED",
  [GeneratedEventType.MilestoneSettled]: "COMPLETED",
  [GeneratedEventType.DisputeResolved]: "COMPLETED",
  [GeneratedEventType.DisputeInitiated]: "DISPUTED",
  [GeneratedEventType.TradeExpired]: "EXPIRED",
  [GeneratedEventType.DisputeQuorumResolved]: "COMPLETED",
  [GeneratedEventType.DisputeWithdrawn]: "FUNDED",
  [GeneratedEventType.RefundSplitSettled]: "COMPLETED",
};
