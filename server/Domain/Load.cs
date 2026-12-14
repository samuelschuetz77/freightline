using System.Globalization;

namespace FreightLine.Domain;

/// <summary>The editable facts about a load, as typed into the Post Load form.</summary>
public record LoadDetails(
    string Title,
    string Description,
    string Commodity,
    string OriginCity,
    string OriginState,
    string DestinationCity,
    string DestinationState,
    DateTime PickupAt,
    DateTime DueAt,
    int WeightLbs,
    decimal PostedRate,
    LoadPriority Priority);

/// <summary>Who is looking at a load. Used to decide which "Move to" options are available to them.</summary>
public record Viewer(string UserId, UserRole Role, bool IsContractOwner);

/// <summary>One entry in a card's "Move to" menu: the next status, whether the viewer can take it now, and if not, why.</summary>
public record MoveOption(LoadStatus Status, bool Enabled, string? Reason);

/// <summary>
/// One shipment from an origin to a destination. Every rule about how a load changes lives in
/// the methods below, so a controller can call a rule but cannot skip it.
/// </summary>
public class Load
{
    public int Id { get; set; }
    public int ContractId { get; set; }
    public Contract Contract { get; set; } = null!;

    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    public string Commodity { get; set; } = "";

    public string OriginCity { get; set; } = "";
    public string OriginState { get; set; } = "";
    public double OriginLat { get; set; }
    public double OriginLng { get; set; }
    public string DestinationCity { get; set; } = "";
    public string DestinationState { get; set; } = "";
    public double DestinationLat { get; set; }
    public double DestinationLng { get; set; }
    public int DistanceMiles { get; set; }

    public DateTime PickupAt { get; set; }
    public DateTime DueAt { get; set; }
    public int WeightLbs { get; set; }
    public decimal PostedRate { get; set; }
    public LoadPriority Priority { get; set; } = LoadPriority.Standard;
    public LoadStatus Status { get; set; } = LoadStatus.Posted;

    public int? DriverId { get; set; }
    public Driver? Driver { get; set; }
    public int? AcceptedBidId { get; set; }

    public DateTime? TripStartedAt { get; set; }
    public int? TripDurationSeconds { get; set; }
    public DateTime? DeliveredAt { get; set; }

    public string CreatedById { get; set; } = "";
    public DateTime CreatedAt { get; set; }

    /// <summary>
    /// Concurrency token. Every change bumps it, so if two people act on the same load at once,
    /// the second save fails instead of silently overwriting the first.
    /// </summary>
    public int Version { get; set; }

    public List<Bid> Bids { get; set; } = new();
    public List<LoadDocument> Documents { get; set; } = new();

    // ---- creating and editing ------------------------------------------------------------

    public static Load Post(int contractId, string creatorId, LoadDetails details, DateTime now)
    {
        var load = new Load
        {
            ContractId = contractId,
            CreatedById = creatorId,
            CreatedAt = now,
            Status = LoadStatus.Posted,
        };
        load.Apply(details);
        return load;
    }

    /// <summary>Rule: a load can be edited until it is Booked.</summary>
    public void Edit(LoadDetails details)
    {
        if (Status is not (LoadStatus.Posted or LoadStatus.Bidding))
            throw DomainException.Conflict("This load is already booked, so it can no longer be edited.");
        Apply(details);
        Touch();
    }

    /// <summary>Rule: a load can't be deleted while its truck is on the road.</summary>
    public void EnsureDeletable()
    {
        if (Status == LoadStatus.InTransit)
            throw DomainException.Conflict("This load is in transit and can't be deleted until it is delivered.");
    }

    private void Apply(LoadDetails d)
    {
        var errors = new Dictionary<string, string>();

        if (string.IsNullOrWhiteSpace(d.Title)) errors["title"] = "Enter a title.";
        else if (d.Title.Trim().Length > 120) errors["title"] = "Keep the title under 120 characters.";
        if (string.IsNullOrWhiteSpace(d.Commodity)) errors["commodity"] = "Enter what is being shipped.";
        else if (d.Commodity.Trim().Length > 80) errors["commodity"] = "Keep the commodity under 80 characters.";
        if (d.Description?.Length > 1000) errors["description"] = "Keep the description under 1,000 characters.";

        var origin = CityCatalog.Find(d.OriginCity, d.OriginState);
        var destination = CityCatalog.Find(d.DestinationCity, d.DestinationState);
        if (origin is null) errors["origin"] = "Choose an origin city from the list.";
        if (destination is null) errors["destination"] = "Choose a destination city from the list.";
        if (origin is not null && destination is not null && origin == destination)
            errors["destination"] = "The destination must be different from the origin.";

        if (d.DueAt <= d.PickupAt) errors["dueAt"] = "The delivery deadline must be after the pickup date.";
        if (d.WeightLbs is < 1 or > 48000) errors["weightLbs"] = "Enter a weight between 1 and 48,000 lbs.";
        if (d.PostedRate <= 0 || d.PostedRate > 1_000_000) errors["postedRate"] = "Enter a rate greater than $0.";
        if (!Enum.IsDefined(d.Priority)) errors["priority"] = "Pick a priority.";

        if (errors.Count > 0) throw DomainException.Validation(errors);

        Title = d.Title.Trim();
        Description = (d.Description ?? "").Trim();
        Commodity = d.Commodity.Trim();
        OriginCity = origin!.Name;
        OriginState = origin.State;
        OriginLat = origin.Lat;
        OriginLng = origin.Lng;
        DestinationCity = destination!.Name;
        DestinationState = destination.State;
        DestinationLat = destination.Lat;
        DestinationLng = destination.Lng;
        DistanceMiles = CityCatalog.RoadMiles(origin, destination);
        PickupAt = d.PickupAt;
        DueAt = d.DueAt;
        WeightLbs = d.WeightLbs;
        PostedRate = d.PostedRate;
        Priority = d.Priority;
    }

    // ---- bidding ------------------------------------------------------------------------

    /// <summary>
    /// Rules: only an open load takes bids; a dispatcher has one bid per load (a new one replaces
    /// the old); the first bid moves the load from Posted to Bidding.
    /// </summary>
    public Bid PlaceBid(string dispatcherId, decimal amount, string? note, DateTime now)
    {
        if (Status is not (LoadStatus.Posted or LoadStatus.Bidding))
            throw DomainException.Conflict("This load is no longer open.");
        if (amount <= 0 || amount > 1_000_000)
            throw DomainException.Validation("Enter a bid greater than $0.", "amount");
        if (note?.Length > 200)
            throw DomainException.Validation("Keep the note under 200 characters.", "note");

        var bid = Bids.FirstOrDefault(b => b.DispatcherId == dispatcherId);
        if (bid is null)
        {
            bid = new Bid { DispatcherId = dispatcherId };
            Bids.Add(bid);
        }
        bid.Amount = amount;
        bid.Note = (note ?? "").Trim();
        bid.Status = BidStatus.Pending;
        bid.PlacedAt = now;

        if (Status == LoadStatus.Posted) Status = LoadStatus.Bidding;
        Touch();
        return bid;
    }

    /// <summary>Rule: a load can get many bids, but only one can be accepted. The others become Rejected.</summary>
    public void AcceptBid(int bidId)
    {
        if (Status != LoadStatus.Bidding)
            throw DomainException.Conflict("This load is no longer open.");
        var winner = Bids.FirstOrDefault(b => b.Id == bidId)
            ?? throw DomainException.NotFound("That bid no longer exists.");

        foreach (var bid in Bids)
            bid.Status = bid == winner ? BidStatus.Accepted : BidStatus.Rejected;

        AcceptedBidId = winner.Id;
        Status = LoadStatus.Booked;
        Touch();
    }

    /// <summary>The dispatcher who won the load, once a bid is accepted.</summary>
    public string? WinningDispatcherId =>
        Bids.FirstOrDefault(b => b.Status == BidStatus.Accepted)?.DispatcherId;

    public Bid? AcceptedBid => Bids.FirstOrDefault(b => b.Status == BidStatus.Accepted);

    /// <summary>The cheapest standing offer (ties go to the earlier bid). Needs <see cref="Bids"/> loaded.</summary>
    public Bid? LowestBid => Bids
        .Where(b => b.Status == BidStatus.Pending)
        .OrderBy(b => b.Amount)
        .ThenBy(b => b.PlacedAt)
        .FirstOrDefault();

    // ---- driver and trip -----------------------------------------------------------------

    /// <summary>
    /// Rules: only a Booked load takes a driver; only the winning dispatcher can assign one, and only
    /// from their own drivers; a driver already on a trip can't be assigned.
    /// </summary>
    public void AssignDriver(Driver driver, string actorId)
    {
        if (Status != LoadStatus.Booked)
            throw DomainException.Conflict("A driver can only be assigned to a booked load.");
        EnsureWinner(actorId);
        if (driver.DispatcherId != actorId)
            throw DomainException.Forbidden("You can only assign your own drivers.");
        if (driver.IsOnTrip)
            throw DomainException.Conflict($"{driver.Name} is on a trip right now.");

        Driver = driver;
        DriverId = driver.Id;
        Touch();
    }

    /// <summary>
    /// Rules: a trip can't start until a driver is assigned; only the winning dispatcher starts it;
    /// a driver can be on one trip at a time. Needs <see cref="Driver"/> loaded.
    /// </summary>
    public void StartTrip(string actorId, DateTime now, int durationSeconds)
    {
        if (Status != LoadStatus.Booked)
            throw DomainException.Conflict("Only a booked load can start its trip.");
        EnsureWinner(actorId);
        if (Driver is null)
            throw DomainException.Conflict("Assign a driver before starting the trip.");

        Driver.BeginTrip(Id);
        Status = LoadStatus.InTransit;
        TripStartedAt = now;
        TripDurationSeconds = Math.Max(1, durationSeconds);
        Touch();
    }

    /// <summary>Rule: arrival moves a load to Delivered and frees the driver. Can't happen before the arrival time.</summary>
    public void FinishTrip(DateTime now)
    {
        if (Status != LoadStatus.InTransit)
            throw DomainException.Conflict("Only a load in transit can be delivered.");
        if (now < TripEndsAt)
            throw DomainException.Conflict("The truck has not arrived yet.");

        Status = LoadStatus.Delivered;
        DeliveredAt = TripEndsAt;
        Driver?.EndTrip();
        Touch();
    }

    /// <summary>Used when a dispatcher removes a driver: a Booked load loses its driver assignment, any other load is left alone.</summary>
    public bool ReleaseDriver()
    {
        if (Status != LoadStatus.Booked || DriverId is null) return false;
        Driver = null;
        DriverId = null;
        Touch();
        return true;
    }

    private void EnsureWinner(string actorId)
    {
        if (WinningDispatcherId != actorId)
            throw DomainException.Forbidden("Only the dispatcher who won this load can do that.");
    }

    // ---- the Move to menu ----------------------------------------------------------------

    /// <summary>The single legal next status, or null for a Delivered load.</summary>
    public LoadStatus? NextStatus => Status switch
    {
        LoadStatus.Posted => LoadStatus.Bidding,
        LoadStatus.Bidding => LoadStatus.Booked,
        LoadStatus.Booked => LoadStatus.InTransit,
        LoadStatus.InTransit => LoadStatus.Delivered,
        _ => null,
    };

    /// <summary>What the "Move to" menu shows this viewer: the next status, and what is missing if it is locked.</summary>
    public MoveOption? DescribeNextMove(Viewer viewer)
    {
        if (NextStatus is not { } next) return null;

        return Status switch
        {
            LoadStatus.Posted => new MoveOption(next, false, "Moves to Bidding by itself when the first bid arrives."),
            LoadStatus.Bidding => DescribeAcceptLowest(viewer),
            LoadStatus.Booked => DescribeStartTrip(viewer),
            LoadStatus.InTransit => new MoveOption(next, false, "Moves to Delivered by itself when the truck arrives."),
            _ => null,
        };
    }

    /// <summary>For the shipper, "Move to Booked" accepts the lowest bid. Everyone else only sees why it is locked.</summary>
    private MoveOption DescribeAcceptLowest(Viewer viewer)
    {
        if (!viewer.IsContractOwner)
            return new MoveOption(LoadStatus.Booked, false, "The shipper books the load by accepting a bid.");
        if (LowestBid is not { } lowest)
            return new MoveOption(LoadStatus.Booked, false, "There is no bid to accept yet.");

        var who = string.IsNullOrWhiteSpace(lowest.Dispatcher?.Name) ? "a dispatcher" : lowest.Dispatcher!.Name;
        var amount = lowest.Amount.ToString("C2", CultureInfo.GetCultureInfo("en-US"));
        return new MoveOption(LoadStatus.Booked, true,
            $"Accepts the lowest bid, {amount} from {who}, and rejects the others.");
    }

    private MoveOption DescribeStartTrip(Viewer viewer)
    {
        if (WinningDispatcherId != viewer.UserId)
            return new MoveOption(LoadStatus.InTransit, false, "Only the winning dispatcher can start the trip.");
        if (Driver is null)
            return new MoveOption(LoadStatus.InTransit, false, "Assign a driver first.");
        if (Driver.IsOnTrip)
            return new MoveOption(LoadStatus.InTransit, false, $"{Driver.Name} is on another trip.");
        return new MoveOption(LoadStatus.InTransit, true, null);
    }

    /// <summary>
    /// The one place a "move to this status" request is decided. Only the next status is legal. The shipper can
    /// book a load that has bids (that accepts the lowest one), and the winning dispatcher can start the trip.
    /// Bidding and Delivered happen by themselves, so asking for them is refused.
    /// </summary>
    public void MoveTo(LoadStatus target, Viewer viewer, DateTime now, int tripDurationSeconds)
    {
        if (target == Status)
            throw DomainException.Conflict($"This load is already {Describe(Status)}.");
        if (NextStatus != target)
            throw DomainException.Conflict($"A {Describe(Status)} load can't move straight to {Describe(target)}.");

        var option = DescribeNextMove(viewer)!;
        if (!option.Enabled)
            throw DomainException.Conflict(option.Reason ?? "That move is not available yet.");

        switch (target)
        {
            case LoadStatus.Booked:
                AcceptBid(LowestBid!.Id); // the option above was enabled, so there is a lowest bid
                break;
            case LoadStatus.InTransit:
                StartTrip(viewer.UserId, now, tripDurationSeconds);
                break;
            default:
                throw DomainException.Conflict(option.Reason ?? "That move is not available yet.");
        }
    }

    public static string Describe(LoadStatus status) => status switch
    {
        LoadStatus.InTransit => "In Transit",
        _ => status.ToString(),
    };

    // ---- read-only helpers ---------------------------------------------------------------

    public bool IsOverdue(DateTime now) => Status != LoadStatus.Delivered && DueAt < now;

    public DateTime? TripEndsAt =>
        TripStartedAt is { } start && TripDurationSeconds is { } secs ? start.AddSeconds(secs) : null;

    /// <summary>Seconds of the trip that have passed. Calculated from the start time, never stored, so every screen agrees.</summary>
    public double ElapsedSeconds(DateTime now)
    {
        if (TripStartedAt is not { } start || TripDurationSeconds is not { } total) return 0;
        return Math.Clamp((now - start).TotalSeconds, 0, total);
    }

    public double Progress(DateTime now)
    {
        if (Status == LoadStatus.Delivered) return 1;
        if (TripDurationSeconds is not { } total || total <= 0) return 0;
        return Math.Clamp(ElapsedSeconds(now) / total, 0, 1);
    }

    public int MilesLeft(DateTime now) =>
        Status == LoadStatus.Delivered ? 0 : (int)Math.Round(DistanceMiles * (1 - Progress(now)));

    private void Touch() => Version++;
}
