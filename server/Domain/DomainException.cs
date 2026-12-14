namespace FreightLine.Domain;

public enum DomainErrorKind
{
    /// <summary>The request itself is wrong (400).</summary>
    Validation,
    /// <summary>The user is not signed in, or the credentials are wrong (401).</summary>
    Unauthorized,
    /// <summary>The user may not do this (403).</summary>
    Forbidden,
    /// <summary>The thing does not exist (404).</summary>
    NotFound,
    /// <summary>The thing exists but is in the wrong state for this action (409).</summary>
    Conflict,
}

/// <summary>
/// Thrown when a business rule refuses an action. One exception handler turns it into
/// the right HTTP status, so controllers never have to repeat that mapping.
/// </summary>
public class DomainException : Exception
{
    public DomainErrorKind Kind { get; }

    /// <summary>For validation errors: form field name (camelCase) to message.</summary>
    public IReadOnlyDictionary<string, string>? Errors { get; }

    public DomainException(DomainErrorKind kind, string message, IReadOnlyDictionary<string, string>? errors = null) : base(message)
    {
        Kind = kind;
        Errors = errors;
    }

    public static DomainException Validation(string message, string field) =>
        new(DomainErrorKind.Validation, message, new Dictionary<string, string> { [field] = message });

    public static DomainException Validation(IReadOnlyDictionary<string, string> errors) =>
        new(DomainErrorKind.Validation, "Please fix the highlighted fields.", errors);

    public static DomainException Unauthorized(string message) => new(DomainErrorKind.Unauthorized, message);
    public static DomainException Forbidden(string message) => new(DomainErrorKind.Forbidden, message);
    public static DomainException NotFound(string message) => new(DomainErrorKind.NotFound, message);
    public static DomainException Conflict(string message) => new(DomainErrorKind.Conflict, message);
}
