using Microsoft.AspNetCore.Identity;

namespace FreightLine.Domain;

/// <summary>An account. Identity owns the email and password hash; the role lives here.</summary>
public class AppUser : IdentityUser
{
    public string Name { get; set; } = "";
    public UserRole Role { get; set; }
}

public record ContractDetails(string Name, string Customer, string Description, DateOnly StartDate, DateOnly EndDate);

/// <summary>A delivery run or lane that holds many loads. Owned by one shipper, shared with dispatchers.</summary>
public class Contract
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Customer { get; set; } = "";
    public string Description { get; set; } = "";
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }

    public string OwnerId { get; set; } = "";
    public AppUser Owner { get; set; } = null!;

    public List<ContractMember> Members { get; set; } = new();
    public List<Load> Loads { get; set; } = new();

    public static Contract Create(string ownerId, ContractDetails details)
    {
        var contract = new Contract { OwnerId = ownerId };
        contract.Update(details);
        return contract;
    }

    public void Update(ContractDetails d)
    {
        var errors = new Dictionary<string, string>();
        if (string.IsNullOrWhiteSpace(d.Name)) errors["name"] = "Enter a contract name.";
        else if (d.Name.Trim().Length > 100) errors["name"] = "Keep the name under 100 characters.";
        if (string.IsNullOrWhiteSpace(d.Customer)) errors["customer"] = "Enter the customer.";
        else if (d.Customer.Trim().Length > 100) errors["customer"] = "Keep the customer under 100 characters.";
        if (d.Description?.Length > 500) errors["description"] = "Keep the description under 500 characters.";
        if (d.EndDate < d.StartDate) errors["endDate"] = "The end date can't be before the start date.";
        if (errors.Count > 0) throw DomainException.Validation(errors);

        Name = d.Name.Trim();
        Customer = d.Customer.Trim();
        Description = (d.Description ?? "").Trim();
        StartDate = d.StartDate;
        EndDate = d.EndDate;
    }

    /// <summary>Rule: a contract can't be removed while a truck is on the road for it. Needs <see cref="Loads"/> loaded.</summary>
    public void EnsureDeletable()
    {
        if (Loads.Any(l => l.Status == LoadStatus.InTransit))
            throw DomainException.Conflict("This contract has a load in transit. Wait for it to be delivered before deleting the contract.");
    }
}

/// <summary>Links a dispatcher to a contract. This row is what makes a project "shared".</summary>
public class ContractMember
{
    public int ContractId { get; set; }
    public Contract Contract { get; set; } = null!;
    public string UserId { get; set; } = "";
    public AppUser User { get; set; } = null!;
}

public static class TrailerTypes
{
    public static readonly string[] All = { "Dry Van", "Reefer", "Flatbed", "Step Deck", "Tanker", "End Dump", "Belly Dump" };
}

/// <summary>A driver and truck managed by one dispatcher. Not a login.</summary>
public class Driver
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string TruckNumber { get; set; } = "";
    public string TrailerType { get; set; } = "Dry Van";
    public string DispatcherId { get; set; } = "";
    public AppUser Dispatcher { get; set; } = null!;

    /// <summary>Set while the driver is on a trip. Rule: a driver can be on one trip at a time.</summary>
    public int? CurrentLoadId { get; set; }

    public bool IsOnTrip => CurrentLoadId is not null;

    public static Driver Create(string dispatcherId, string name, string truckNumber, string trailerType)
    {
        var driver = new Driver { DispatcherId = dispatcherId };
        driver.Update(name, truckNumber, trailerType);
        return driver;
    }

    public void Update(string name, string truckNumber, string trailerType)
    {
        var errors = new Dictionary<string, string>();
        if (string.IsNullOrWhiteSpace(name)) errors["name"] = "Enter the driver's name.";
        else if (name.Trim().Length > 80) errors["name"] = "Keep the name under 80 characters.";
        if (string.IsNullOrWhiteSpace(truckNumber)) errors["truckNumber"] = "Enter the truck number.";
        else if (truckNumber.Trim().Length > 20) errors["truckNumber"] = "Keep the truck number under 20 characters.";
        if (!TrailerTypes.All.Contains(trailerType)) errors["trailerType"] = "Pick a trailer type from the list.";
        if (errors.Count > 0) throw DomainException.Validation(errors);

        Name = name.Trim();
        TruckNumber = truckNumber.Trim();
        TrailerType = trailerType;
    }

    internal void BeginTrip(int loadId)
    {
        if (IsOnTrip) throw DomainException.Conflict($"{Name} is already on a trip.");
        CurrentLoadId = loadId;
    }

    internal void EndTrip() => CurrentLoadId = null;
}

/// <summary>A dispatcher's offer to haul a load. One per dispatcher per load; a new bid replaces the old one.</summary>
public class Bid
{
    public int Id { get; set; }
    public int LoadId { get; set; }
    public Load Load { get; set; } = null!;
    public string DispatcherId { get; set; } = "";
    public AppUser Dispatcher { get; set; } = null!;
    public decimal Amount { get; set; }
    public string Note { get; set; } = "";
    public BidStatus Status { get; set; } = BidStatus.Pending;
    public DateTime PlacedAt { get; set; }
}

/// <summary>Metadata for a file attached to a load. The bytes live in the server's uploads folder.</summary>
public class LoadDocument
{
    public int Id { get; set; }
    public int LoadId { get; set; }
    public Load Load { get; set; } = null!;
    public DocumentType Type { get; set; }
    public string FileName { get; set; } = "";
    public string StoredFileName { get; set; } = "";
    public long SizeBytes { get; set; }
    public string UploadedById { get; set; } = "";
    public AppUser UploadedBy { get; set; } = null!;
    public DateTime UploadedAt { get; set; }
}
