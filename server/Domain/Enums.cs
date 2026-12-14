namespace FreightLine.Domain;

/// <summary>What kind of account a user has. Chosen at sign-up and stored on the account.</summary>
public enum UserRole
{
    Shipper,
    Dispatcher,
}

/// <summary>The five stages of a load, in the only order it may move through them.</summary>
public enum LoadStatus
{
    Posted,
    Bidding,
    Booked,
    InTransit,
    Delivered,
}

public enum LoadPriority
{
    Hot,
    Standard,
    Flexible,
}

public enum BidStatus
{
    Pending,
    Accepted,
    Rejected,
}

public enum DocumentType
{
    RateConfirmation,
    BillOfLading,
    ProofOfDelivery,
}
