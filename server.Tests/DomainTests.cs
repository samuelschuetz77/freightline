using FreightLine.Domain;

namespace FreightLine.Tests;

/// <summary>The business rules from the proposal, tested directly on the domain classes (no database, no HTTP).</summary>
public class DomainTests
{
    private static readonly DateTime Now = new(2026, 12, 12, 12, 0, 0, DateTimeKind.Utc);
    private const string Shipper = "shipper-1";
    private const string DispatcherA = "dispatcher-a";
    private const string DispatcherB = "dispatcher-b";

    private static LoadDetails Details(DateTime? pickup = null, DateTime? due = null) => new(
        "Frozen vegetables", "38 pallets", "Vegetables",
        "Denver", "CO", "Salt Lake City", "UT",
        pickup ?? Now.AddDays(1), due ?? Now.AddDays(3), 30000, 2100m, LoadPriority.Hot);

    private static Load NewLoad(int id = 1)
    {
        var load = Load.Post(1, Shipper, Details(), Now);
        load.Id = id;
        return load;
    }

    /// <summary>A load that has two bids and has been booked to dispatcher A. Bid ids are assigned by hand (no database here).</summary>
    private static Load BookedToA()
    {
        var load = NewLoad();
        load.PlaceBid(DispatcherA, 1850m, null, Now);
        load.PlaceBid(DispatcherB, 1990m, null, Now);
        load.Bids[0].Id = 10;
        load.Bids[1].Id = 11;
        load.AcceptBid(10);
        return load;
    }

    private static Driver NewDriver(string dispatcherId, int id = 1) =>
        new() { Id = id, Name = "Marcus Reed", TruckNumber = "T-101", TrailerType = "Dry Van", DispatcherId = dispatcherId };

    private static DomainException Refused(Action action) => Assert.Throws<DomainException>(action);

    // ---- posting ----

    [Fact]
    public void A_new_load_starts_Posted()
    {
        var load = NewLoad();
        Assert.Equal(LoadStatus.Posted, load.Status);
        Assert.True(load.DistanceMiles > 400);
    }

    [Fact]
    public void Deadline_before_pickup_is_refused_on_the_dueAt_field()
    {
        var error = Refused(() => Load.Post(1, Shipper, Details(pickup: Now.AddDays(5), due: Now.AddDays(2)), Now));
        Assert.Equal(DomainErrorKind.Validation, error.Kind);
        Assert.Contains("dueAt", error.Errors!.Keys);
    }

    [Fact]
    public void Empty_fields_and_a_non_positive_rate_report_every_problem_at_once()
    {
        var bad = Details() with { Title = " ", PostedRate = 0m, OriginCity = "Nowhere" };
        var error = Refused(() => Load.Post(1, Shipper, bad, Now));
        Assert.Contains("title", error.Errors!.Keys);
        Assert.Contains("postedRate", error.Errors.Keys);
        Assert.Contains("origin", error.Errors.Keys);
    }

    // ---- bidding (rules 1 and 2) ----

    [Fact]
    public void The_first_bid_moves_a_Posted_load_to_Bidding()
    {
        var load = NewLoad();
        load.PlaceBid(DispatcherA, 1850m, "can do", Now);
        Assert.Equal(LoadStatus.Bidding, load.Status);
    }

    [Fact]
    public void A_new_bid_from_the_same_dispatcher_replaces_the_old_one()
    {
        var load = NewLoad();
        load.PlaceBid(DispatcherA, 1850m, null, Now);
        load.PlaceBid(DispatcherA, 1700m, null, Now);
        Assert.Single(load.Bids);
        Assert.Equal(1700m, load.Bids[0].Amount);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-25)]
    public void A_bid_must_be_greater_than_zero(int amount)
    {
        var error = Refused(() => NewLoad().PlaceBid(DispatcherA, amount, null, Now));
        Assert.Contains("amount", error.Errors!.Keys);
    }

    [Fact]
    public void Accepting_a_bid_books_the_load_and_rejects_every_other_bid()
    {
        var load = BookedToA();
        Assert.Equal(LoadStatus.Booked, load.Status);
        Assert.Equal(BidStatus.Accepted, load.Bids[0].Status);
        Assert.Equal(BidStatus.Rejected, load.Bids[1].Status);
        Assert.Equal(1, load.Bids.Count(b => b.Status == BidStatus.Accepted));
        Assert.Equal(DispatcherA, load.WinningDispatcherId);
    }

    [Fact]
    public void A_booked_load_takes_no_more_bids_and_cannot_be_accepted_twice()
    {
        var load = BookedToA();
        Assert.Equal(DomainErrorKind.Conflict, Refused(() => load.PlaceBid(DispatcherB, 100m, null, Now)).Kind);
        Assert.Equal(DomainErrorKind.Conflict, Refused(() => load.AcceptBid(11)).Kind);
        Assert.Equal(BidStatus.Accepted, load.Bids[0].Status);
    }

    [Fact]
    public void A_booked_load_cannot_be_edited_but_a_bidding_one_can()
    {
        var bidding = NewLoad();
        bidding.PlaceBid(DispatcherA, 1850m, null, Now);
        bidding.Edit(Details() with { Title = "Edited" });
        Assert.Equal("Edited", bidding.Title);

        Assert.Equal(DomainErrorKind.Conflict, Refused(() => BookedToA().Edit(Details())).Kind);
    }

    // ---- status moves (test 10) ----

    [Fact]
    public void A_Posted_load_cannot_move_straight_to_Delivered()
    {
        var load = NewLoad();
        var error = Refused(() => load.MoveTo(LoadStatus.Delivered, new Viewer(DispatcherA, UserRole.Dispatcher, false), Now, 60));
        Assert.Equal(DomainErrorKind.Conflict, error.Kind);
        Assert.Equal(LoadStatus.Posted, load.Status);
    }

    [Fact]
    public void The_Move_to_menu_explains_what_is_missing()
    {
        var load = BookedToA();
        var winner = new Viewer(DispatcherA, UserRole.Dispatcher, false);

        var noDriver = load.DescribeNextMove(winner)!;
        Assert.False(noDriver.Enabled);
        Assert.Contains("driver", noDriver.Reason, StringComparison.OrdinalIgnoreCase);

        load.AssignDriver(NewDriver(DispatcherA), DispatcherA);
        Assert.True(load.DescribeNextMove(winner)!.Enabled);

        var rival = load.DescribeNextMove(new Viewer(DispatcherB, UserRole.Dispatcher, false))!;
        Assert.False(rival.Enabled);
    }

    [Fact]
    public void The_shipper_can_book_a_bidding_load_from_the_Move_to_menu_which_accepts_the_lowest_bid()
    {
        var load = NewLoad();
        load.PlaceBid(DispatcherA, 1850m, null, Now);
        load.PlaceBid(DispatcherB, 1700m, null, Now);
        load.Bids[0].Id = 10;
        load.Bids[1].Id = 11;
        var shipper = new Viewer(Shipper, UserRole.Shipper, IsContractOwner: true);

        var option = load.DescribeNextMove(shipper)!;
        Assert.True(option.Enabled);
        Assert.Contains("$1,700.00", option.Reason);

        load.MoveTo(LoadStatus.Booked, shipper, Now, 60);
        Assert.Equal(LoadStatus.Booked, load.Status);
        Assert.Equal(DispatcherB, load.WinningDispatcherId);
        Assert.Equal(BidStatus.Rejected, load.Bids[0].Status);
    }

    [Fact]
    public void A_dispatcher_cannot_book_a_load_from_the_Move_to_menu()
    {
        var load = NewLoad();
        load.PlaceBid(DispatcherA, 1850m, null, Now);
        load.Bids[0].Id = 10;

        var dispatcher = new Viewer(DispatcherA, UserRole.Dispatcher, IsContractOwner: false);
        Assert.False(load.DescribeNextMove(dispatcher)!.Enabled);
        Assert.Equal(DomainErrorKind.Conflict, Refused(() => load.MoveTo(LoadStatus.Booked, dispatcher, Now, 60)).Kind);
        Assert.Equal(LoadStatus.Bidding, load.Status);
    }

    // ---- driver and trip (rules 4, 5, 9) ----

    [Fact]
    public void Only_the_winning_dispatcher_can_assign_a_driver_and_only_their_own()
    {
        var load = BookedToA();
        Assert.Equal(DomainErrorKind.Forbidden, Refused(() => load.AssignDriver(NewDriver(DispatcherB), DispatcherB)).Kind);
        Assert.Equal(DomainErrorKind.Forbidden, Refused(() => load.AssignDriver(NewDriver(DispatcherB), DispatcherA)).Kind);
        load.AssignDriver(NewDriver(DispatcherA), DispatcherA);
        Assert.NotNull(load.Driver);
    }

    [Fact]
    public void A_trip_cannot_start_without_a_driver()
    {
        var load = BookedToA();
        var error = Refused(() => load.StartTrip(DispatcherA, Now, 60));
        Assert.Equal(DomainErrorKind.Conflict, error.Kind);
        Assert.Equal(LoadStatus.Booked, load.Status);
    }

    [Fact]
    public void Only_the_winner_can_start_the_trip()
    {
        var load = BookedToA();
        load.AssignDriver(NewDriver(DispatcherA), DispatcherA);
        Assert.Equal(DomainErrorKind.Forbidden, Refused(() => load.StartTrip(DispatcherB, Now, 60)).Kind);
        Assert.Equal(DomainErrorKind.Forbidden, Refused(() => load.StartTrip(Shipper, Now, 60)).Kind);
    }

    [Fact]
    public void A_driver_can_be_on_only_one_trip_at_a_time()
    {
        var driver = NewDriver(DispatcherA);

        var first = BookedToA();
        first.AssignDriver(driver, DispatcherA);
        first.StartTrip(DispatcherA, Now, 60);
        Assert.True(driver.IsOnTrip);

        var second = BookedToA();
        second.Id = 2;
        Assert.Equal(DomainErrorKind.Conflict, Refused(() => second.AssignDriver(driver, DispatcherA)).Kind);
    }

    [Fact]
    public void Finishing_a_trip_delivers_the_load_and_frees_the_driver_but_not_before_arrival()
    {
        var driver = NewDriver(DispatcherA);
        var load = BookedToA();
        load.AssignDriver(driver, DispatcherA);
        load.StartTrip(DispatcherA, Now, 60);

        Assert.Equal(DomainErrorKind.Conflict, Refused(() => load.FinishTrip(Now.AddSeconds(30))).Kind);
        Assert.Equal(LoadStatus.InTransit, load.Status);

        load.FinishTrip(Now.AddSeconds(61));
        Assert.Equal(LoadStatus.Delivered, load.Status);
        Assert.Equal(Now.AddSeconds(60), load.DeliveredAt);
        Assert.False(driver.IsOnTrip);
    }

    [Fact]
    public void A_load_in_transit_cannot_be_deleted()
    {
        var load = BookedToA();
        load.AssignDriver(NewDriver(DispatcherA), DispatcherA);
        load.StartTrip(DispatcherA, Now, 60);
        Assert.Equal(DomainErrorKind.Conflict, Refused(load.EnsureDeletable).Kind);
    }

    // ---- tracking is calculated, not stored ----

    [Fact]
    public void Progress_is_calculated_from_the_start_time()
    {
        var load = BookedToA();
        load.AssignDriver(NewDriver(DispatcherA), DispatcherA);
        load.StartTrip(DispatcherA, Now, 100);

        Assert.Equal(0.25, load.Progress(Now.AddSeconds(25)), 3);
        Assert.Equal(1.0, load.Progress(Now.AddSeconds(500)), 3);
        Assert.Equal(load.DistanceMiles, load.MilesLeft(Now));
        Assert.Equal(0, load.MilesLeft(Now.AddSeconds(100)));
    }

    // ---- trip time: drive time only, in real time ----

    [Fact]
    public void A_short_local_haul_takes_about_ten_minutes()
    {
        var manti = Load.Post(1, Shipper, Details() with { OriginCity = "Manti", OriginState = "UT", DestinationCity = "Ephraim", DestinationState = "UT" }, Now);
        Assert.InRange(manti.DistanceMiles, 6, 11);
        Assert.InRange(TripEstimate.Minutes(manti.DistanceMiles), 8, 12);
    }

    [Fact]
    public void A_long_haul_takes_hours_at_truck_speed()
    {
        var denverToSaltLake = NewLoad(); // about 437 road miles
        var hours = TripEstimate.Seconds(denverToSaltLake.DistanceMiles) / 3600.0;
        Assert.InRange(hours, 7, 9.5);
    }

    [Fact]
    public void The_dispatcher_can_set_the_trip_minutes_but_not_to_nonsense()
    {
        Assert.Equal(600, TripEstimate.SecondsFor(distanceMiles: 8, overrideMinutes: 10));
        Assert.Equal(TripEstimate.Seconds(8), TripEstimate.SecondsFor(8, null));
        Assert.Contains("estimatedMinutes", Refused(() => TripEstimate.SecondsFor(8, 0)).Errors!.Keys);
        Assert.Contains("estimatedMinutes", Refused(() => TripEstimate.SecondsFor(8, TripEstimate.MaxMinutes + 1)).Errors!.Keys);
    }

    [Fact]
    public void Dump_trucks_are_valid_trailer_types()
    {
        var driver = Driver.Create(DispatcherA, "Dale Jensen", "T-510", "End Dump");
        Assert.Equal("End Dump", driver.TrailerType);
        Assert.Equal("Belly Dump", Driver.Create(DispatcherA, "Cody Larsen", "T-511", "Belly Dump").TrailerType);
    }

    // ---- statistics (test 8, rule 6) ----

    [Fact]
    public void Stats_are_calculated_from_the_loads()
    {
        var delivered = BookedToA();
        delivered.AssignDriver(NewDriver(DispatcherA), DispatcherA);
        delivered.StartTrip(DispatcherA, Now.AddDays(-2), 60);
        delivered.FinishTrip(Now);

        var inTransit = BookedToA();
        inTransit.Id = 2;
        inTransit.AssignDriver(NewDriver(DispatcherA, id: 2), DispatcherA);
        inTransit.StartTrip(DispatcherA, Now, 3600);

        var overdue = Load.Post(1, Shipper, Details(pickup: Now.AddDays(-5), due: Now.AddDays(-1)), Now.AddDays(-6));
        var fresh = NewLoad(4);

        var stats = StatsCalculator.Compute(new[] { delivered, inTransit, overdue, fresh }, Now, Shipper, viewerIsOwner: true);

        Assert.Equal(4, stats.Total);
        Assert.Equal(1, stats.Completed);
        Assert.Equal(1, stats.InProgress);
        Assert.Equal(1, stats.Overdue);
        Assert.Equal(25, stats.CompletionPercent);
        Assert.Equal(1850m * 2, stats.BookedRevenue);
    }

    [Fact]
    public void A_dispatcher_only_sees_revenue_from_loads_they_won()
    {
        var won = BookedToA();
        var lost = BookedToA();
        lost.Bids[0].DispatcherId = "someone-else";

        var asA = StatsCalculator.Compute(new[] { won, lost }, Now, DispatcherA, viewerIsOwner: false);
        Assert.Equal(1850m, asA.BookedRevenue);
    }

    [Fact]
    public void A_contract_with_no_loads_is_zero_percent_not_a_crash()
    {
        var stats = StatsCalculator.Compute(Array.Empty<Load>(), Now, Shipper, true);
        Assert.Equal(0, stats.CompletionPercent);
    }
}
