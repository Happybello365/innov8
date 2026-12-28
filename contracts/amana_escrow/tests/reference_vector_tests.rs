//! Runs each settlement reference vector through a real trade (#690).
//!
//! See `docs/settlement-reference-vectors.md`.

use amana_escrow::test_fixture::AdminSignerFixture;
use serde::Deserialize;
use soroban_sdk::String as SStr;

const VECTORS: &str =
    include_str!("../../../shared-test-fixtures/settlement_reference_vectors.json");

#[derive(Deserialize)]
struct Vectors {
    release: Vec<Release>,
    dispute: Vec<Dispute>,
}

#[derive(Debug, Deserialize)]
struct Release {
    amount: i64,
    fee_bps: u32,
    fee: i64,
    seller_amount: i64,
}

#[derive(Debug, Deserialize)]
struct Dispute {
    amount: i64,
    seller_gets_bps: u32,
    buyer_loss_bps: u32,
    seller_loss_bps: u32,
    fee_bps: u32,
    buyer_refund: i64,
    fee: i64,
    seller_amount: i64,
}

fn vectors() -> Vectors {
    serde_json::from_str(VECTORS).expect("reference vectors must be valid JSON")
}

fn funded(f: &AdminSignerFixture, amount: i64, buyer_loss: u32, seller_loss: u32) -> u64 {
    let amount = i128::from(amount);
    f.mint(&f.buyer, amount);
    let tid = f.client().create_trade(
        &f.buyer,
        &f.seller,
        &amount,
        &buyer_loss,
        &seller_loss,
        &None,
    );
    f.client().deposit(&tid);
    tid
}

/// (seller, buyer, fees) after settlement.
fn balances(f: &AdminSignerFixture) -> (i128, i128, i128) {
    (
        f.token().balance(&f.seller),
        f.token().balance(&f.buyer),
        f.client().get_accrued_fees(),
    )
}

#[test]
fn release_vectors_match_the_contract() {
    let vectors = vectors().release;
    assert!(!vectors.is_empty());
    for v in vectors {
        let f = AdminSignerFixture::new_with_fee_bps(v.fee_bps);
        let tid = funded(&f, v.amount, 5_000, 5_000);
        f.client().confirm_delivery(&tid);
        f.client().release_funds(&tid, &f.buyer);
        assert_eq!(
            balances(&f),
            (v.seller_amount.into(), 0, v.fee.into()),
            "{v:?}"
        );
        assert_eq!(v.seller_amount + v.fee, v.amount, "{v:?}");
    }
}

#[test]
fn dispute_vectors_match_the_contract() {
    let vectors = vectors().dispute;
    assert!(!vectors.is_empty());
    for v in vectors {
        let f = AdminSignerFixture::new_with_fee_bps(v.fee_bps);
        let tid = funded(&f, v.amount, v.buyer_loss_bps, v.seller_loss_bps);
        f.client()
            .initiate_dispute(&tid, &f.buyer, &SStr::from_str(&f.env, "QmDispute"));
        f.client()
            .resolve_dispute(&tid, &f.mediator, &v.seller_gets_bps);
        assert_eq!(
            balances(&f),
            (v.seller_amount.into(), v.buyer_refund.into(), v.fee.into()),
            "{v:?}"
        );
        assert_eq!(v.seller_amount + v.buyer_refund + v.fee, v.amount, "{v:?}");
    }
}
