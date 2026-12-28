//! Milestone amendments by mutual consent (#691).

use amana_escrow::TradeStatus;
use amana_escrow::test_fixture::AdminSignerFixture;
use soroban_sdk::{String, Vec, vec};

const AMOUNT: i128 = 10_000;

/// A funded trade with milestones of 5,000, 3,000 and 2,000.
fn staged() -> (AdminSignerFixture, u64) {
    let f = AdminSignerFixture::new();
    f.client().set_staged_release_enabled(&true);
    let tid = f.client().create_staged_trade(
        &f.buyer,
        &f.seller,
        &AMOUNT,
        &5000u32,
        &5000u32,
        &None,
        &vec![&f.env, 5_000i128, 3_000i128, 2_000i128],
    );
    f.mint(&f.buyer, AMOUNT);
    f.client().deposit(&tid);
    (f, tid)
}

fn milestones(f: &AdminSignerFixture, tid: u64) -> std::vec::Vec<(i128, bool)> {
    f.client()
        .get_trade_tranches(&tid)
        .unwrap()
        .iter()
        .map(|t| (t.amount, t.released))
        .collect()
}

#[test]
fn an_accepted_amendment_replaces_only_unpaid_milestones() {
    let (f, tid) = staged();
    f.client().confirm_delivery(&tid);
    f.client().release_funds(&tid, &f.buyer);

    let new = vec![&f.env, 1_000i128, 4_000i128];
    f.client().propose_milestone_amendment(&tid, &f.seller, &new);
    assert_eq!(
        milestones(&f, tid),
        [(5_000, true), (3_000, false), (2_000, false)],
        "a proposal alone changes nothing"
    );

    f.client().accept_milestone_amendment(&tid, &f.buyer, &new);
    assert_eq!(
        milestones(&f, tid),
        [(5_000, true), (1_000, false), (4_000, false)]
    );
    assert!(f.client().get_milestone_amendment(&tid).is_none());

    f.client().release_funds(&tid, &f.buyer);
    f.client().release_funds(&tid, &f.buyer);
    assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Completed);
    assert_eq!(
        f.token().balance(&f.seller) + f.client().get_accrued_fees(),
        AMOUNT
    );
}

#[test]
#[should_panic(expected = "The proposer cannot accept their own amendment")]
fn a_proposer_cannot_accept_their_own_amendment() {
    let (f, tid) = staged();
    let new = vec![&f.env, AMOUNT];
    f.client().propose_milestone_amendment(&tid, &f.buyer, &new);
    f.client().accept_milestone_amendment(&tid, &f.buyer, &new);
}

#[test]
fn only_the_parties_can_take_part() {
    let (f, tid) = staged();
    let new = vec![&f.env, AMOUNT];
    for who in [&f.admin, &f.mediator, &f.stranger] {
        assert!(
            f.client()
                .try_propose_milestone_amendment(&tid, who, &new)
                .is_err()
        );
    }
    f.client().propose_milestone_amendment(&tid, &f.buyer, &new);
    for who in [&f.admin, &f.mediator, &f.stranger] {
        assert!(
            f.client()
                .try_accept_milestone_amendment(&tid, who, &new)
                .is_err()
        );
        assert!(
            f.client()
                .try_cancel_milestone_amendment(&tid, who)
                .is_err()
        );
    }
}

#[test]
fn new_milestones_must_be_positive_and_match_the_unpaid_total() {
    let (f, tid) = staged();
    for bad in [
        Vec::new(&f.env),
        vec![&f.env, AMOUNT - 1],
        vec![&f.env, AMOUNT + 1],
        vec![&f.env, AMOUNT, 0i128],
        vec![&f.env, AMOUNT + 1, -1i128],
        vec![&f.env, i128::MAX, i128::MAX],
    ] {
        assert!(
            f.client()
                .try_propose_milestone_amendment(&tid, &f.buyer, &bad)
                .is_err()
        );
    }
}

#[test]
#[should_panic(expected = "milestones do not match the proposal")]
fn a_replaced_proposal_cannot_be_accepted_by_mistake() {
    let (f, tid) = staged();
    let seen = vec![&f.env, 2_000i128, 8_000i128];
    f.client()
        .propose_milestone_amendment(&tid, &f.seller, &seen);
    f.client()
        .propose_milestone_amendment(&tid, &f.seller, &vec![&f.env, 9_000i128, 1_000i128]);
    f.client().accept_milestone_amendment(&tid, &f.buyer, &seen);
}

#[test]
fn a_proposal_lapses_when_a_milestone_is_paid() {
    let (f, tid) = staged();
    f.client().confirm_delivery(&tid);
    let new = vec![&f.env, AMOUNT];
    f.client().propose_milestone_amendment(&tid, &f.seller, &new);
    f.client().release_funds(&tid, &f.buyer);
    assert!(
        f.client()
            .try_accept_milestone_amendment(&tid, &f.buyer, &new)
            .is_err()
    );
}

#[test]
fn either_party_can_cancel_a_proposal_once() {
    for by_buyer in [true, false] {
        let (f, tid) = staged();
        let new = vec![&f.env, AMOUNT];
        f.client().propose_milestone_amendment(&tid, &f.seller, &new);
        let who = if by_buyer { &f.buyer } else { &f.seller };
        f.client().cancel_milestone_amendment(&tid, who);
        assert!(
            f.client()
                .try_accept_milestone_amendment(&tid, &f.buyer, &new)
                .is_err()
        );
        assert!(
            f.client()
                .try_cancel_milestone_amendment(&tid, who)
                .is_err()
        );
    }
}

#[test]
fn milestones_cannot_be_amended_during_a_dispute() {
    let (f, tid) = staged();
    let new = vec![&f.env, AMOUNT];
    f.client().propose_milestone_amendment(&tid, &f.seller, &new);
    f.client()
        .initiate_dispute(&tid, &f.buyer, &String::from_str(&f.env, "QmDispute"));
    assert!(
        f.client()
            .try_accept_milestone_amendment(&tid, &f.buyer, &new)
            .is_err()
    );
    assert!(
        f.client()
            .try_propose_milestone_amendment(&tid, &f.buyer, &new)
            .is_err()
    );
}

#[test]
#[should_panic(expected = "Trade has no milestones")]
fn a_single_payment_trade_cannot_be_amended() {
    let f = AdminSignerFixture::new();
    f.client().set_staged_release_enabled(&true);
    let tid = f.funded_trade(AMOUNT);
    f.client()
        .propose_milestone_amendment(&tid, &f.buyer, &vec![&f.env, AMOUNT]);
}
