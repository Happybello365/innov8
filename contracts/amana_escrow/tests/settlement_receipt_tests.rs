//! Settlement receipts (#688).

use amana_escrow::test_fixture::AdminSignerFixture;
use soroban_sdk::{
    String, Vec,
    testutils::{Events as _, Ledger as _},
    vec,
    xdr::{ContractEventBody, ScVal},
};

const AMOUNT: i128 = 10_000;

#[derive(Debug, PartialEq)]
struct Receipt {
    outcome: std::string::String,
    seller: i128,
    refund: i128,
    fee: i128,
    clawed_back: i128,
    total: i128,
}

/// Receipts published by the most recent contract call.
fn receipts(f: &AdminSignerFixture) -> std::vec::Vec<Receipt> {
    let all = f.env.events().all();
    all.events()
        .iter()
        .filter_map(|event| {
            let ContractEventBody::V0(body) = &event.body;
            match body.topics.first() {
                Some(ScVal::Symbol(s)) if s.0.to_string() == "SETRCP" => {}
                _ => return None,
            }
            let ScVal::Map(Some(map)) = &body.data else {
                panic!("receipt data must be a map");
            };
            let field = |name: &str| {
                map.0.iter()
                    .find(|e| matches!(&e.key, ScVal::Symbol(s) if s.0.to_string() == name))
                    .map(|e| e.val.clone())
                    .unwrap_or_else(|| panic!("receipt has no field {name}"))
            };
            let amount = |name: &str| match field(name) {
                ScVal::I128(v) => (i128::from(v.hi) << 64) | i128::from(v.lo),
                other => panic!("{name} is not an i128: {other:?}"),
            };
            let outcome = match field("outcome") {
                ScVal::Vec(Some(v)) => match v.0.first() {
                    Some(ScVal::Symbol(s)) => s.0.to_string(),
                    other => panic!("unexpected outcome {other:?}"),
                },
                other => panic!("unexpected outcome {other:?}"),
            };
            Some(Receipt {
                outcome,
                seller: amount("seller_amount"),
                refund: amount("buyer_refund"),
                fee: amount("fee_amount"),
                clawed_back: amount("clawed_back"),
                total: amount("total_amount"),
            })
        })
        .collect()
}

fn receipt(outcome: &str, seller: i128, refund: i128, fee: i128, clawed_back: i128) -> Receipt {
    Receipt {
        outcome: outcome.into(),
        seller,
        refund,
        fee,
        clawed_back,
        total: AMOUNT,
    }
}

fn staged_trade(f: &AdminSignerFixture, milestones: Vec<i128>) -> u64 {
    f.client().set_staged_release_enabled(&true);
    let tid = f.client().create_staged_trade(
        &f.buyer,
        &f.seller,
        &AMOUNT,
        &5000u32,
        &5000u32,
        &None,
        &milestones,
    );
    f.mint(&f.buyer, AMOUNT);
    f.client().deposit(&tid);
    f.client().confirm_delivery(&tid);
    tid
}

#[test]
fn a_release_publishes_one_receipt() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    assert!(receipts(&f).is_empty());
    f.client().confirm_delivery(&tid);
    f.client().release_funds(&tid, &f.buyer);
    assert_eq!(receipts(&f), [receipt("Released", 9_900, 0, 100, 0)]);
}

#[test]
fn a_dispute_receipt_covers_all_three_shares() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    f.client()
        .initiate_dispute(&tid, &f.buyer, &String::from_str(&f.env, "QmDispute"));
    f.client().resolve_dispute(&tid, &f.mediator, &5_000u32);
    assert_eq!(
        receipts(&f),
        [receipt("DisputeResolved", 7_425, 2_500, 75, 0)]
    );
}

#[test]
fn cancelling_only_publishes_a_receipt_when_funds_were_held() {
    let f = AdminSignerFixture::new();
    let unfunded =
        f.client()
            .create_trade(&f.buyer, &f.seller, &AMOUNT, &5000u32, &5000u32, &None);
    f.client().cancel_trade(&unfunded, &f.buyer);
    assert!(receipts(&f).is_empty());

    let funded = f.funded_trade(AMOUNT);
    f.client().refund(&funded);
    assert_eq!(receipts(&f), [receipt("Cancelled", 0, AMOUNT, 0, 0)]);
}

#[test]
fn an_expired_trade_is_refunded_with_a_receipt() {
    let f = AdminSignerFixture::new();
    f.env.ledger().with_mut(|l| l.timestamp = 1_700_000_000);
    let deadline = Some(1_700_000_000u64 + 3_600);
    let tid =
        f.client()
            .create_trade(&f.buyer, &f.seller, &AMOUNT, &5000u32, &5000u32, &deadline);
    f.mint(&f.buyer, AMOUNT);
    f.client().deposit(&tid);
    f.env.ledger().with_mut(|l| l.timestamp += 3_601);
    f.client().claim_expiry_refund(&tid, &f.buyer);
    assert_eq!(receipts(&f), [receipt("Expired", 0, AMOUNT, 0, 0)]);
    assert_eq!(f.token().balance(&f.buyer), AMOUNT);
}

#[test]
fn clawbacks_are_included_in_the_final_receipt() {
    let f = AdminSignerFixture::new();
    let tid = f.funded_trade(AMOUNT);
    f.client().admin_clawback(&tid, &4_000i128, &f.treasury);
    assert!(receipts(&f).is_empty(), "the trade is still open");
    f.client().admin_clawback(&tid, &6_000i128, &f.treasury);
    assert_eq!(receipts(&f), [receipt("ClawedBack", 0, 0, 0, AMOUNT)]);

    let tid = f.funded_trade(AMOUNT);
    f.client().admin_clawback(&tid, &4_000i128, &f.treasury);
    f.client().confirm_delivery(&tid);
    f.client().release_funds(&tid, &f.buyer);
    assert_eq!(receipts(&f), [receipt("Released", 5_940, 0, 60, 4_000)]);
}

#[test]
fn milestones_publish_one_receipt_covering_every_payment() {
    let f = AdminSignerFixture::new();
    let tid = staged_trade(&f, vec![&f.env, 4_000i128, 6_000i128]);
    f.client().release_funds(&tid, &f.buyer);
    assert!(receipts(&f).is_empty(), "a milestone remains");

    // The fee rate changes between payments: 1% of 4,000, then 2% of 6,000.
    f.client().update_fee_bps(&200u32);
    f.client().release_funds(&tid, &f.buyer);
    assert_eq!(receipts(&f), [receipt("Released", 9_840, 0, 160, 0)]);
    assert_eq!(f.token().balance(&f.seller), 9_840);
    assert_eq!(f.client().get_accrued_fees(), 160);
}
