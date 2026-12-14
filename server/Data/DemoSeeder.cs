using FreightLine.Domain;
using Microsoft.AspNetCore.Identity;

namespace FreightLine.Data;

/// <summary>
/// Demo data for the first start. It is built by calling the same domain methods the API uses, so the
/// seeded loads are in states the rules could really produce. Dates are relative to "now" so there is
/// always an overdue load and a trip in progress. Trips run in real time, so the seeded trucks arrive
/// within minutes (the Sanpete gravel runs) to hours (the long hauls), and the open loads are due weeks
/// out. To get a fresh set of trucks on the road, reset the demo data (delete the database file).
/// </summary>
public static class DemoSeeder
{
    public const string ShipperEmail = "shipper@freightline.demo";
    public const string DispatcherEmail = "dispatcher@freightline.demo";
    public const string Dispatcher2Email = "dispatcher2@freightline.demo";
    public const string OutsiderEmail = "outsider@freightline.demo";
    public const string TestUserName = "test";
    public const string TestPassword = "password";

    public static async Task SeedAsync(AppDbContext db, UserManager<AppUser> users, DateTime now)
    {
        var shipper = await CreateUserAsync(users, "Riley Shaw", ShipperEmail, "Shipper123!", UserRole.Shipper);
        var dispatcher = await CreateUserAsync(users, "Jordan Ames", DispatcherEmail, "Dispatcher123!", UserRole.Dispatcher);
        var dispatcher2 = await CreateUserAsync(users, "Taylor Brooks", Dispatcher2Email, "Dispatcher123!", UserRole.Dispatcher);
        await CreateUserAsync(users, "Morgan Lee", OutsiderEmail, "Outsider123!", UserRole.Dispatcher);
        var tester = await CreateTestUserAsync(users);

        // ---- fleets (drivers belong to a dispatcher) ----
        var marcus = Driver.Create(dispatcher.Id, "Marcus Reed", "T-101", "Dry Van");
        var elena = Driver.Create(dispatcher.Id, "Elena Ortiz", "T-204", "Reefer");
        var sam = Driver.Create(dispatcher.Id, "Sam Whitfield", "T-318", "Flatbed");
        var priya = Driver.Create(dispatcher.Id, "Priya Nair", "T-422", "Dry Van");
        var hank = Driver.Create(dispatcher2.Id, "Hank Moreau", "S-12", "Dry Van");
        var lena = Driver.Create(dispatcher2.Id, "Lena Fischer", "S-27", "Reefer");
        var casey = Driver.Create(tester.Id, "Casey Cole", "TST-1", "End Dump");
        var dale = Driver.Create(dispatcher.Id, "Dale Jensen", "T-510", "End Dump");
        var cody = Driver.Create(dispatcher.Id, "Cody Larsen", "T-511", "Belly Dump");
        var wade = Driver.Create(dispatcher.Id, "Wade Christensen", "T-512", "End Dump");
        var rex = Driver.Create(dispatcher2.Id, "Rex Olsen", "S-40", "End Dump");
        db.Drivers.AddRange(marcus, elena, sam, priya, hank, lena, casey, dale, cody, wade, rex);

        // ---- contract A: a rich board with every status and two competing dispatchers ----
        var acme = Contract.Create(shipper.Id, new ContractDetails(
            "Acme Foods: Denver to Salt Lake",
            "Acme Foods Co.",
            "Weekly grocery distribution out of the Denver warehouse. Refrigerated and dry freight.",
            DateOnly.FromDateTime(now.AddDays(-30)),
            DateOnly.FromDateTime(now.AddDays(60))));
        acme.Members.Add(new ContractMember { UserId = dispatcher.Id });
        acme.Members.Add(new ContractMember { UserId = dispatcher2.Id });
        acme.Members.Add(new ContractMember { UserId = tester.Id });
        db.Contracts.Add(acme);
        await db.SaveChangesAsync();

        // Delivered: finished ten days ago.
        var a1 = await PostAsync(db, acme, shipper, now.AddDays(-20), Details(
            "Frozen vegetables to Salt Lake distribution center", "38 pallets, keep at 0 F.", "Frozen vegetables",
            "Denver", "CO", "Salt Lake City", "UT", now.AddDays(-12), now.AddDays(-10), 31000, 2100m, LoadPriority.Standard));
        var a1Bid = await BidAsync(db, a1, dispatcher, 2050m, "Reefer available, can pick up day-of.", now.AddDays(-19));
        await BookAsync(db, a1, a1Bid);
        await AssignAsync(db, a1, marcus, dispatcher);
        await StartAsync(db, a1, dispatcher, now.AddDays(-11), TripEstimate.Seconds(a1.DistanceMiles));
        await FinishAsync(db, a1, now);

        // In transit: a long haul (about 8 hours at truck speed), a quarter of the way there.
        var a2 = await PostAsync(db, acme, shipper, now.AddDays(-4), Details(
            "Packaged snacks, 40 pallets", "Dry goods for the Salt Lake grocery chain.", "Packaged snacks",
            "Denver", "CO", "Salt Lake City", "UT", now.AddDays(-2), now.AddDays(10), 26000, 1800m, LoadPriority.Hot));
        var a2Bid = await BidAsync(db, a2, dispatcher, 1750m, "", now.AddDays(-3));
        await BookAsync(db, a2, a2Bid);
        await AssignAsync(db, a2, marcus, dispatcher);
        await StartAsync(db, a2, dispatcher, now.AddHours(-2), TripEstimate.Seconds(a2.DistanceMiles));

        // Booked, no driver yet: ready for the assign-and-start demo. A rival bid lost.
        var a3 = await PostAsync(db, acme, shipper, now.AddDays(-3), Details(
            "Canned goods to Omaha", "22 pallets of canned vegetables.", "Canned goods",
            "Denver", "CO", "Omaha", "NE", now.AddDays(1), now.AddDays(14), 24000, 2000m, LoadPriority.Standard));
        var a3Win = await BidAsync(db, a3, dispatcher, 1850m, "Dry van, driver ready Thursday.", now.AddDays(-2));
        await BidAsync(db, a3, dispatcher2, 1990m, "", now.AddDays(-2));
        await BookAsync(db, a3, a3Win);

        // Bidding with two bids: accept one to see the other get Rejected.
        var a4 = await PostAsync(db, acme, shipper, now.AddDays(-1), Details(
            "Refrigerated dairy order", "Milk, yogurt and cheese. Reefer required, 34-38 F.", "Dairy",
            "Denver", "CO", "Salt Lake City", "UT", now.AddDays(2), now.AddDays(12), 28000, 2500m, LoadPriority.Hot));
        await BidAsync(db, a4, dispatcher, 2400m, "Reefer T-204 free that day.", now.AddHours(-20));
        await BidAsync(db, a4, dispatcher2, 2320m, "Can do it for less with a morning pickup.", now.AddHours(-10));

        // Posted and already overdue: shows the red border.
        await PostAsync(db, acme, shipper, now.AddDays(-8), Details(
            "Bakery supplies", "Flour and sugar, 18 pallets. Missed its window.", "Bakery supplies",
            "Denver", "CO", "Boise", "ID", now.AddDays(-5), now.AddDays(-1), 21000, 2600m, LoadPriority.Hot));

        await PostAsync(db, acme, shipper, now.AddHours(-6), Details(
            "Seasonal produce", "Fresh produce, needs a reefer.", "Produce",
            "Denver", "CO", "Phoenix", "AZ", now.AddDays(1), now.AddDays(14), 30000, 3300m, LoadPriority.Hot));

        await PostAsync(db, acme, shipper, now.AddHours(-3), Details(
            "Paper goods", "Napkins and cups. No rush.", "Paper goods",
            "Denver", "CO", "Reno", "NV", now.AddDays(6), now.AddDays(30), 15000, 2900m, LoadPriority.Flexible));

        // ---- contract B: exactly four loads (1 delivered, 1 in transit, 1 overdue, 1 posted) ----
        var harbor = Contract.Create(shipper.Id, new ContractDetails(
            "Harbor Retail: Seattle to Boise",
            "Harbor Retail Inc.",
            "Seasonal retail replenishment from the Seattle port to Boise stores.",
            DateOnly.FromDateTime(now.AddDays(-14)),
            DateOnly.FromDateTime(now.AddDays(45))));
        harbor.Members.Add(new ContractMember { UserId = dispatcher.Id });
        harbor.Members.Add(new ContractMember { UserId = tester.Id });
        db.Contracts.Add(harbor);
        await db.SaveChangesAsync();

        var b1 = await PostAsync(db, harbor, shipper, now.AddDays(-13), Details(
            "Returned goods consolidation", "Pallets of returns heading back to the Boise warehouse.", "Retail returns",
            "Seattle", "WA", "Boise", "ID", now.AddDays(-9), now.AddDays(-7), 12000, 3100m, LoadPriority.Flexible));
        var b1Bid = await BidAsync(db, b1, dispatcher, 3000m, "", now.AddDays(-12));
        await BookAsync(db, b1, b1Bid);
        await AssignAsync(db, b1, sam, dispatcher);
        await StartAsync(db, b1, dispatcher, now.AddDays(-8), TripEstimate.Seconds(b1.DistanceMiles));
        await FinishAsync(db, b1, now);

        var b2 = await PostAsync(db, harbor, shipper, now.AddDays(-3), Details(
            "Holiday apparel, 30 pallets", "Boxed apparel for the Boise flagship.", "Apparel",
            "Seattle", "WA", "Boise", "ID", now.AddDays(-2), now.AddDays(12), 14000, 3200m, LoadPriority.Hot));
        var b2Bid = await BidAsync(db, b2, dispatcher, 3150m, "", now.AddDays(-2));
        await BookAsync(db, b2, b2Bid);
        await AssignAsync(db, b2, elena, dispatcher);
        await StartAsync(db, b2, dispatcher, now.AddHours(-3), TripEstimate.Seconds(b2.DistanceMiles));

        await PostAsync(db, harbor, shipper, now.AddDays(-7), Details(
            "Outdoor furniture, 12 pallets", "Patio sets. Past its delivery window.", "Furniture",
            "Seattle", "WA", "Spokane", "WA", now.AddDays(-4), now.AddDays(-2), 9000, 1400m, LoadPriority.Standard));

        await PostAsync(db, harbor, shipper, now.AddDays(-1), Details(
            "Garden tools", "Boxed tools, 8 pallets.", "Garden tools",
            "Seattle", "WA", "Portland", "OR", now.AddDays(3), now.AddDays(20), 7000, 900m, LoadPriority.Standard));

        // ---- contract C: Sanpete County gravel. Short local hauls with real drive times ----
        // Manti to Ephraim is about 8 road miles, so a truck is on the road for about 10 minutes. The seeded
        // trucks are partway through their trips, so the Trucks in Transit section looks like a working day.
        var gravel = Contract.Create(shipper.Id, new ContractDetails(
            "Sanpete County Gravel: Manti Pit Hauling",
            "Sanpete County Road Department",
            "Road base, pea gravel, and crushed rock hauled from the Manti pit to county road and town projects across Sanpete County.",
            DateOnly.FromDateTime(now.AddDays(-20)),
            DateOnly.FromDateTime(now.AddDays(75))));
        gravel.Members.Add(new ContractMember { UserId = dispatcher.Id });
        gravel.Members.Add(new ContractMember { UserId = dispatcher2.Id });
        gravel.Members.Add(new ContractMember { UserId = tester.Id });
        db.Contracts.Add(gravel);
        await db.SaveChangesAsync();

        // Delivered yesterday.
        var g1 = await PostAsync(db, gravel, shipper, now.AddDays(-2), Details(
            "Road base for Ephraim Main Street", "Three-quarter-inch road base, 22 tons, for the Main Street patch.", "Road base",
            "Manti", "UT", "Ephraim", "UT", now.AddHours(-26), now.AddHours(-24), 44000, 420m, LoadPriority.Standard));
        var g1Bid = await BidAsync(db, g1, dispatcher, 400m, "End dump available at the pit.", now.AddDays(-2).AddHours(1));
        await BookAsync(db, g1, g1Bid);
        await AssignAsync(db, g1, wade, dispatcher);
        await StartAsync(db, g1, dispatcher, now.AddHours(-25), TripEstimate.Seconds(g1.DistanceMiles));
        await FinishAsync(db, g1, now);

        // On the road right now, at different points along their routes.
        var g2 = await PostAsync(db, gravel, shipper, now.AddHours(-5), Details(
            "Road base for Ephraim canal road", "22 tons of road base for the canal maintenance road.", "Road base",
            "Manti", "UT", "Ephraim", "UT", now.AddHours(-1), now.AddHours(3), 44000, 420m, LoadPriority.Hot));
        var g2Bid = await BidAsync(db, g2, dispatcher, 410m, "", now.AddHours(-4));
        await BookAsync(db, g2, g2Bid);
        await AssignAsync(db, g2, dale, dispatcher);
        await StartAsync(db, g2, dispatcher, now.AddMinutes(-4), TripEstimate.Seconds(g2.DistanceMiles));

        var g3 = await PostAsync(db, gravel, shipper, now.AddHours(-6), Details(
            "Crushed rock for Mt. Pleasant city shop", "Crushed rock for the city shop yard.", "Crushed rock",
            "Manti", "UT", "Mt. Pleasant", "UT", now.AddHours(-1), now.AddHours(4), 46000, 720m, LoadPriority.Standard));
        var g3Bid = await BidAsync(db, g3, dispatcher, 700m, "Belly dump spreads it as we go.", now.AddHours(-5));
        await BookAsync(db, g3, g3Bid);
        await AssignAsync(db, g3, cody, dispatcher);
        await StartAsync(db, g3, dispatcher, now.AddMinutes(-11), TripEstimate.Seconds(g3.DistanceMiles));

        var g4 = await PostAsync(db, gravel, shipper, now.AddHours(-7), Details(
            "Road base for Fairview fairgrounds", "Road base for the fairgrounds parking lot.", "Road base",
            "Manti", "UT", "Fairview", "UT", now.AddHours(-1), now.AddHours(5), 48000, 900m, LoadPriority.Standard));
        var g4Bid = await BidAsync(db, g4, dispatcher2, 880m, "", now.AddHours(-6));
        await BookAsync(db, g4, g4Bid);
        await AssignAsync(db, g4, rex, dispatcher2);
        await StartAsync(db, g4, dispatcher2, now.AddMinutes(-20), TripEstimate.Seconds(g4.DistanceMiles));

        // Booked with a driver already assigned: open one and click Start Trip to watch a real 10-minute delivery.
        var g5 = await PostAsync(db, gravel, shipper, now.AddHours(-3), Details(
            "Pea gravel for Ephraim school playground", "Pea gravel, 20 tons, for the playground surface.", "Pea gravel",
            "Manti", "UT", "Ephraim", "UT", now.AddHours(1), now.AddHours(8), 40000, 420m, LoadPriority.Standard));
        var g5Bid = await BidAsync(db, g5, dispatcher, 405m, "Wade can go as soon as you say.", now.AddHours(-2));
        await BookAsync(db, g5, g5Bid);
        await AssignAsync(db, g5, wade, dispatcher);

        // Booked to the test account, with its driver already assigned.
        var g6 = await PostAsync(db, gravel, shipper, now.AddHours(-3), Details(
            "Road base for Spring City ball field", "Road base for the infield and warning track.", "Road base",
            "Manti", "UT", "Spring City", "UT", now.AddHours(1), now.AddHours(9), 44000, 580m, LoadPriority.Standard));
        var g6Win = await BidAsync(db, g6, tester, 560m, "", now.AddHours(-2));
        await BidAsync(db, g6, dispatcher2, 590m, "", now.AddHours(-2));
        await BookAsync(db, g6, g6Win);
        await AssignAsync(db, g6, casey, tester);

        // Open for bids: two competing offers to compare.
        var g7 = await PostAsync(db, gravel, shipper, now.AddHours(-2), Details(
            "Sand for Moroni road shoulders", "Washed sand for the shoulder repair.", "Sand",
            "Manti", "UT", "Moroni", "UT", now.AddDays(1), now.AddDays(6), 44000, 650m, LoadPriority.Hot));
        await BidAsync(db, g7, dispatcher, 630m, "", now.AddHours(-1));
        await BidAsync(db, g7, dispatcher2, 610m, "Morning pickup, we can beat the heat.", now.AddMinutes(-30));

        await PostAsync(db, gravel, shipper, now.AddHours(-1), Details(
            "Gravel for Gunnison irrigation canal road", "Gravel for the canal access road.", "Gravel",
            "Manti", "UT", "Gunnison", "UT", now.AddDays(2), now.AddDays(10), 44000, 520m, LoadPriority.Standard));

        // Posted and already overdue: shows the red border.
        await PostAsync(db, gravel, shipper, now.AddDays(-5), Details(
            "Topsoil for Fountain Green cemetery", "Screened topsoil. Missed its window.", "Topsoil",
            "Manti", "UT", "Fountain Green", "UT", now.AddDays(-3), now.AddDays(-1), 36000, 780m, LoadPriority.Flexible));
    }


    private static async Task<AppUser> CreateUserAsync(UserManager<AppUser> users, string name, string email, string password, UserRole role)
    {
        var user = new AppUser { UserName = email, Email = email, Name = name, Role = role, EmailConfirmed = true };
        var result = await users.CreateAsync(user, password);
        if (!result.Succeeded)
            throw new InvalidOperationException($"Could not seed {email}: {string.Join("; ", result.Errors.Select(e => e.Description))}");
        return user;
    }

    /// <summary>
    /// A quick account for manual testing: username "test", password "password", a dispatcher on both contracts.
    /// "password" is too weak for the sign-up rules (8+ characters with a number), so the hash is set directly
    /// here. Real sign-ups still go through the full password rules.
    /// </summary>
    private static async Task<AppUser> CreateTestUserAsync(UserManager<AppUser> users)
    {
        var user = new AppUser
        {
            UserName = TestUserName,
            Email = "test@freightline.demo",
            Name = "Test User",
            Role = UserRole.Dispatcher,
            EmailConfirmed = true,
        };
        user.PasswordHash = users.PasswordHasher.HashPassword(user, TestPassword);
        var result = await users.CreateAsync(user);
        if (!result.Succeeded)
            throw new InvalidOperationException($"Could not seed the test account: {string.Join("; ", result.Errors.Select(e => e.Description))}");
        return user;
    }

    private static LoadDetails Details(
        string title, string description, string commodity,
        string originCity, string originState, string destCity, string destState,
        DateTime pickupAt, DateTime dueAt, int weightLbs, decimal rate, LoadPriority priority) =>
        new(title, description, commodity, originCity, originState, destCity, destState, pickupAt, dueAt, weightLbs, rate, priority);

    private static async Task<Load> PostAsync(AppDbContext db, Contract contract, AppUser shipper, DateTime postedAt, LoadDetails details)
    {
        var load = Load.Post(contract.Id, shipper.Id, details, postedAt);
        db.Loads.Add(load);
        await db.SaveChangesAsync();
        return load;
    }

    private static async Task<Bid> BidAsync(AppDbContext db, Load load, AppUser dispatcher, decimal amount, string note, DateTime at)
    {
        var bid = load.PlaceBid(dispatcher.Id, amount, note, at);
        await db.SaveChangesAsync();
        return bid;
    }

    private static async Task BookAsync(AppDbContext db, Load load, Bid winner)
    {
        load.AcceptBid(winner.Id);
        await db.SaveChangesAsync();
    }

    private static async Task AssignAsync(AppDbContext db, Load load, Driver driver, AppUser dispatcher)
    {
        await db.SaveChangesAsync(); // make sure the driver has an id
        load.AssignDriver(driver, dispatcher.Id);
        await db.SaveChangesAsync();
    }

    private static async Task StartAsync(AppDbContext db, Load load, AppUser dispatcher, DateTime startedAt, int seconds)
    {
        load.StartTrip(dispatcher.Id, startedAt, seconds);
        await db.SaveChangesAsync();
    }

    private static async Task FinishAsync(AppDbContext db, Load load, DateTime now)
    {
        load.FinishTrip(now);
        await db.SaveChangesAsync();
    }
}
