//! Issues #677, #678, #679 — milestone allocation, milestone-scoped release
//! authorization, and partial milestone delivery settlement.
#[cfg(test)]
mod milestone_tests {
    use crate::test_fixture::AdminSignerFixture;
    use crate::TradeStatus;
    use soroban_sdk::Vec;

    fn milestone_amounts(f: &AdminSignerFixture, amounts: &[i128]) -> Vec<i128> {
        let mut v = Vec::new(&f.env);
        for a in amounts {
            v.push_back(*a);
        }
        v
    }

    fn milestone_trade(f: &AdminSignerFixture, amount: i128, amounts: &[i128]) -> u64 {
        f.client().set_staged_release_enabled(&true);
        f.mint(&f.buyer, amount);
        let tid = f.client().create_milestone_trade(
            &f.buyer,
            &f.seller,
            &amount,
            &5000u32,
            &5000u32,
            &None,
            &milestone_amounts(f, amounts),
        );
        f.client().deposit(&tid);
        tid
    }

    fn balance(f: &AdminSignerFixture, who: &soroban_sdk::Address) -> i128 {
        f.token().balance(who)
    }

    #[test]
    fn allocation_must_cover_the_escrowed_value_exactly() {
        let f = AdminSignerFixture::new();
        f.client().set_staged_release_enabled(&true);
        f.mint(&f.buyer, 10_000);

        let res = f.client().try_create_milestone_trade(
            &f.buyer,
            &f.seller,
            &10_000i128,
            &5000u32,
            &5000u32,
            &None,
            &milestone_amounts(&f, &[4_000, 5_000]),
        );
        assert!(res.is_err(), "milestones must sum exactly to the trade amount");

        let empty = Vec::new(&f.env);
        let res = f.client().try_create_milestone_trade(
            &f.buyer,
            &f.seller,
            &10_000i128,
            &5000u32,
            &5000u32,
            &None,
            &empty,
        );
        assert!(res.is_err(), "empty milestone allocations must be rejected");

        let res = f.client().try_create_milestone_trade(
            &f.buyer,
            &f.seller,
            &10_000i128,
            &5000u32,
            &5000u32,
            &None,
            &milestone_amounts(&f, &[0, 10_000]),
        );
        assert!(res.is_err(), "non-positive milestone amounts must be rejected");

        let tid = f.client().create_milestone_trade(
            &f.buyer,
            &f.seller,
            &10_000i128,
            &5000u32,
            &5000u32,
            &None,
            &milestone_amounts(&f, &[6_000, 4_000]),
        );
        let milestones = f.client().get_milestones(&tid).unwrap();
        assert_eq!(milestones.len(), 2);
        assert_eq!(milestones.get(0).unwrap().amount, 6_000);
        assert_eq!(milestones.get(1).unwrap().amount, 4_000);
    }

    #[test]
    fn allocation_updates_require_buyer_or_admin_authorization() {
        let f = AdminSignerFixture::new();
        f.client().set_staged_release_enabled(&true);
        f.mint(&f.buyer, 10_000);
        let tid = f.client().create_trade(
            &f.buyer,
            &f.seller,
            &10_000i128,
            &5000u32,
            &5000u32,
            &None,
        );

        let res = f.client().try_set_milestone_allocations(
            &tid,
            &f.stranger,
            &milestone_amounts(&f, &[10_000]),
        );
        assert!(res.is_err(), "strangers must not allocate milestones");

        f.client()
            .set_milestone_allocations(&tid, &f.admin, &milestone_amounts(&f, &[5_000, 5_000]));
        assert_eq!(f.client().get_milestones(&tid).unwrap().len(), 2);

        f.client().deposit(&tid);
        let res = f.client().try_set_milestone_allocations(
            &tid,
            &f.buyer,
            &milestone_amounts(&f, &[3_000, 7_000]),
        );
        assert!(res.is_err(), "allocations are frozen once funded");
    }

    #[test]
    fn milestone_release_is_authorized_per_milestone_and_rejects_replays() {
        let f = AdminSignerFixture::new();
        let tid = milestone_trade(&f, 10_000, &[6_000, 4_000]);
        f.client().confirm_delivery(&tid);

        let res = f.client().try_release_milestone(&tid, &2u32, &f.buyer);
        assert!(res.is_err(), "out-of-range milestone index must be rejected");

        let res = f.client().try_release_milestone(&tid, &0u32, &f.stranger);
        assert!(res.is_err(), "unauthorized callers must not release milestones");

        f.client().release_milestone(&tid, &1u32, &f.buyer);
        assert_eq!(balance(&f, &f.seller), 4_000 - 40);
        assert_eq!(balance(&f, &f.contract_id), 6_000);
        assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Delivered);

        let res = f.client().try_release_milestone(&tid, &1u32, &f.buyer);
        assert!(res.is_err(), "releasing an already-settled milestone must fail");

        f.client().release_milestone(&tid, &0u32, &f.admin);
        assert_eq!(balance(&f, &f.seller), 10_000 - 100);
        assert_eq!(balance(&f, &f.contract_id), 0);
        assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Completed);
        assert_eq!(f.client().get_claimed_amount(&tid), 10_000);
        assert_eq!(f.client().get_accrued_fees(), 100);
    }

    #[test]
    fn release_funds_routes_to_the_next_unsettled_milestone() {
        let f = AdminSignerFixture::new();
        let tid = milestone_trade(&f, 10_000, &[6_000, 4_000]);
        f.client().confirm_delivery(&tid);

        f.client().release_funds(&tid, &f.buyer);
        assert_eq!(balance(&f, &f.seller), 6_000 - 60);
        assert_eq!(balance(&f, &f.contract_id), 4_000);

        f.client().release_funds(&tid, &f.buyer);
        assert_eq!(balance(&f, &f.seller), 10_000 - 100);
        assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Completed);
    }

    #[test]
    fn partial_milestone_settlement_conservs_escrow_value() {
        let f = AdminSignerFixture::new();
        let tid = milestone_trade(&f, 10_000, &[10_000]);

        // README partial-delivery example: delivered 6_000, loss 4_000,
        // fee 1% charged on the delivered value only.
        f.client()
            .settle_milestone_partial(&tid, &0u32, &6_000i128, &f.buyer);
        assert_eq!(balance(&f, &f.seller), 5_940);
        assert_eq!(balance(&f, &f.buyer), 4_000);
        assert_eq!(balance(&f, &f.contract_id), 0);
        assert_eq!(f.client().get_accrued_fees(), 60);
        assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Completed);
        let milestones = f.client().get_milestones(&tid).unwrap();
        assert_eq!(milestones.get(0).unwrap().delivered_amount, Some(6_000));
    }

    #[test]
    fn total_loss_milestone_refunds_the_full_milestone_value() {
        let f = AdminSignerFixture::new();
        let tid = milestone_trade(&f, 10_000, &[10_000]);

        f.client()
            .settle_milestone_partial(&tid, &0u32, &0i128, &f.buyer);
        assert_eq!(balance(&f, &f.seller), 0);
        assert_eq!(balance(&f, &f.buyer), 10_000);
        assert_eq!(balance(&f, &f.contract_id), 0);
        assert_eq!(f.client().get_accrued_fees(), 0);
        assert_eq!(f.client().get_trade(&tid).status, TradeStatus::Completed);
    }

    #[test]
    fn invalid_partial_settlements_leave_the_escrow_unchanged() {
        let f = AdminSignerFixture::new();
        let tid = milestone_trade(&f, 10_000, &[10_000]);

        let res = f
            .client()
            .try_settle_milestone_partial(&tid, &0u32, &(-1i128), &f.buyer);
        assert!(res.is_err(), "negative delivered amounts must be rejected");

        let res = f
            .client()
            .try_settle_milestone_partial(&tid, &0u32, &10_001i128, &f.buyer);
        assert!(res.is_err(), "delivered amounts above the milestone must be rejected");

        let res = f
            .client()
            .try_settle_milestone_partial(&tid, &1u32, &5_000i128, &f.buyer);
        assert!(res.is_err(), "out-of-range milestone index must be rejected");

        let res = f
            .client()
            .try_settle_milestone_partial(&tid, &0u32, &5_000i128, &f.stranger);
        assert!(res.is_err(), "unauthorized callers must not settle milestones");

        f.client()
            .settle_milestone_partial(&tid, &0u32, &5_000i128, &f.buyer);

        let res = f
            .client()
            .try_settle_milestone_partial(&tid, &0u32, &5_000i128, &f.buyer);
        assert!(res.is_err(), "repeated settlement of one milestone must fail");

        let res = f.client().try_refund(&tid);
        assert!(res.is_err(), "refunds must not over-pay settled milestones");
        assert_eq!(balance(&f, &f.contract_id), 0);
        assert_eq!(balance(&f, &f.seller), 4_950);
        assert_eq!(balance(&f, &f.buyer), 5_000);
    }
}
