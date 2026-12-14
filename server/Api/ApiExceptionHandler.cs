using FreightLine.Domain;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace FreightLine.Api;

/// <summary>The JSON error shape every failed request returns. The frontend shows <c>detail</c> and puts <c>errors</c> under fields.</summary>
public record ApiProblem(int Status, string Title, string Detail, IReadOnlyDictionary<string, string>? Errors = null);

/// <summary>
/// One place that turns exceptions into HTTP responses, so controllers never repeat that mapping.
/// A rule refused by the domain becomes 400/401/403/404/409; two people changing the same row becomes 409;
/// anything unexpected becomes a plain 500 with no internal details.
/// </summary>
public class ApiExceptionHandler(ILogger<ApiExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        var problem = exception switch
        {
            DomainException d => FromDomain(d),
            DbUpdateConcurrencyException => new ApiProblem(409, "Conflict",
                "Someone else just changed this. The page has been refreshed. Please try again."),
            DbUpdateException { InnerException: SqliteException { SqliteErrorCode: 19 } } => new ApiProblem(409, "Conflict",
                "That conflicts with something that already exists, or was just changed by someone else."),
            BadHttpRequestException b => new ApiProblem(400, "Bad Request", b.Message),
            _ => null,
        };

        if (problem is null)
        {
            logger.LogError(exception, "Unhandled error on {Method} {Path}", context.Request.Method, context.Request.Path);
            problem = new ApiProblem(500, "Server Error", "Something went wrong on the server. Please try again.");
        }

        context.Response.StatusCode = problem.Status;
        await context.Response.WriteAsJsonAsync(problem, options: null, contentType: "application/problem+json", ct);
        return true;
    }

    private static ApiProblem FromDomain(DomainException d) => d.Kind switch
    {
        DomainErrorKind.Validation => new ApiProblem(400, "Validation failed", d.Message, d.Errors),
        DomainErrorKind.Unauthorized => new ApiProblem(401, "Unauthorized", d.Message),
        DomainErrorKind.Forbidden => new ApiProblem(403, "Forbidden", d.Message),
        DomainErrorKind.NotFound => new ApiProblem(404, "Not Found", d.Message),
        _ => new ApiProblem(409, "Conflict", d.Message),
    };

    /// <summary>Model-binding failures (bad JSON, wrong enum name) get the same shape as domain validation errors.</summary>
    public static ApiProblem FromModelState(ModelStateDictionary state)
    {
        var errors = new Dictionary<string, string>();
        foreach (var (key, entry) in state)
        {
            if (entry.Errors.Count == 0) continue;
            var field = key.StartsWith("$.") ? key[2..] : key;
            field = string.IsNullOrEmpty(field) ? "body" : char.ToLowerInvariant(field[0]) + field[1..];
            var message = entry.Errors[0].ErrorMessage;
            errors[field] = string.IsNullOrWhiteSpace(message) || message.Contains("JSON", StringComparison.OrdinalIgnoreCase)
                ? "Enter a valid value."
                : message;
        }
        return new ApiProblem(400, "Validation failed", "Please fix the highlighted fields.", errors);
    }
}
