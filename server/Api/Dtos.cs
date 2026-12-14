using FreightLine.Domain;

namespace FreightLine.Api;

// ---- requests ---------------------------------------------------------------------------

public record SignupRequest(string? Name, string? Email, string? Password, UserRole Role);
public record LoginRequest(string? Email, string? Password);
public record ContractRequest(string? Name, string? Customer, string? Description, DateOnly StartDate, DateOnly EndDate);
public record AddMemberRequest(string? Email);
public record LoadRequest(
    string? Title,
    string? Description,
    string? Commodity,
    string? OriginCity,
    string? OriginState,
    string? DestinationCity,
    string? DestinationState,
    DateTime PickupAt,
    DateTime DueAt,
    int WeightLbs,
    decimal PostedRate,
    LoadPriority Priority);
public record BidRequest(decimal Amount, string? Note);
public record AssignDriverRequest(int DriverId);
public record MoveRequest(LoadStatus To);
public record StartTripRequest(int? EstimatedMinutes);
public record DriverRequest(string? Name, string? TruckNumber, string? TrailerType);

// ---- responses --------------------------------------------------------------------------

public record UserDto(string Id, string Name, string Email, UserRole Role);

public record StatsDto(int Total, int Open, int Completed, int InProgress, int Overdue, int CompletionPercent, decimal BookedRevenue);

public record MemberDto(string UserId, string Name, string? Email);

public record ContractDto(
    int Id,
    string Name,
    string Customer,
    string Description,
    DateOnly StartDate,
    DateOnly EndDate,
    string OwnerName,
    bool IsOwner,
    int MemberCount,
    StatsDto Stats);

public record ContractDetailDto(ContractDto Contract, IReadOnlyList<MemberDto> Members);

public record DriverRefDto(int Id, string Name, string TruckNumber);

public record DriverDto(int Id, string Name, string TruckNumber, string TrailerType, bool IsOnTrip, string? CurrentLoadTitle);

public record MoveOptionDto(LoadStatus Status, bool Enabled, string? Reason);

public record BidDto(int Id, int LoadId, string DispatcherId, string DispatcherName, decimal Amount, string Note, BidStatus Status, DateTime PlacedAt);

public record LoadDto(
    int Id,
    int ContractId,
    string ContractName,
    string Title,
    string Description,
    string Commodity,
    string OriginCity,
    string OriginState,
    string DestinationCity,
    string DestinationState,
    double OriginLat,
    double OriginLng,
    double DestinationLat,
    double DestinationLng,
    DateTime PickupAt,
    DateTime DueAt,
    int WeightLbs,
    decimal PostedRate,
    LoadPriority Priority,
    LoadStatus Status,
    int DistanceMiles,
    int EstimatedTripMinutes,
    DriverRefDto? Driver,
    decimal? AcceptedAmount,
    int BidCount,
    decimal? LowestBid,
    BidDto? MyBid,
    DateTime? TripStartedAt,
    int? TripDurationSeconds,
    DateTime? DeliveredAt,
    bool IsOverdue,
    double Progress,
    double ElapsedSeconds,
    int MilesLeft,
    DateTime? EtaAt,
    MoveOptionDto? NextMove,
    bool CanEdit,
    bool CanDelete,
    bool IsWinner,
    int Version);

public record DocumentDto(int Id, int LoadId, DocumentType Type, string FileName, long SizeBytes, string UploadedByName, DateTime UploadedAt, bool CanDelete);

public record LoadDetailDto(
    LoadDto Load,
    IReadOnlyList<BidDto> Bids,
    IReadOnlyList<DocumentDto> Documents,
    DateTime ServerNow);

public record DashboardDto(StatsDto Stats, int ContractCount, IReadOnlyList<LoadDto> InTransit, DateTime ServerNow);

public record CityDto(string Name, string State, string Label, double Lat, double Lng);
