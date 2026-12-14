using FreightLine.Data;
using FreightLine.Domain;
using FreightLine.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FreightLine.Api;

public class DocumentUpload
{
    public IFormFile? File { get; set; }
    public DocumentType? Type { get; set; }
}

[ApiController]
[Route("api")]
public class DocumentsController(
    AppDbContext db,
    AccessService access,
    IChangeNotifier notifier,
    DocumentStorage storage,
    TimeProvider time) : ControllerBase
{
    /// <summary>
    /// Anyone on the contract can attach a PDF, PNG, or JPG up to 5 MB. The request limit is set above 5 MB
    /// on purpose, so an oversized file reaches the check below and the user gets a clear message.
    /// </summary>
    [HttpPost("loads/{loadId:int}/documents")]
    [RequestSizeLimit(25 * 1024 * 1024)]
    public async Task<ActionResult<DocumentDto>> Upload(int loadId, [FromForm] DocumentUpload form, CancellationToken ct)
    {
        var (load, viewer) = await access.GetLoadAsync(loadId, ownerOnly: false, ct);

        if (form.Type is null || !Enum.IsDefined(form.Type.Value))
            throw DomainException.Validation("Choose a document type.", "type");
        var extension = await storage.ValidateAsync(form.File, ct);

        var stored = await storage.SaveAsync(form.File!, extension, ct);
        try
        {
            var document = new LoadDocument
            {
                LoadId = load.Id,
                Type = form.Type.Value,
                FileName = Path.GetFileName(form.File!.FileName),
                StoredFileName = stored,
                SizeBytes = form.File.Length,
                UploadedById = viewer.UserId,
                UploadedAt = time.GetUtcNow().UtcDateTime,
            };
            document.UploadedBy = (await db.Users.FindAsync([viewer.UserId], ct))!;
            db.LoadDocuments.Add(document);
            await db.SaveChangesAsync(ct);

            await notifier.LoadChangedAsync(load.ContractId, load.Id);
            return Created($"/api/documents/{document.Id}/download", document.ToDto(viewer));
        }
        catch
        {
            storage.Delete(stored); // don't leave a file behind for a record that was never saved
            throw;
        }
    }

    [HttpGet("documents/{id:int}/download")]
    public async Task<IActionResult> Download(int id, CancellationToken ct)
    {
        var document = await db.LoadDocuments.Include(d => d.Load).FirstOrDefaultAsync(d => d.Id == id, ct)
            ?? throw DomainException.NotFound("That document does not exist.");
        await access.GetContractAsync(document.Load.ContractId, ownerOnly: false, ct);

        var stream = storage.OpenRead(document.StoredFileName)
            ?? throw DomainException.NotFound("The file is missing from the server.");

        var ext = Path.GetExtension(document.StoredFileName).ToLowerInvariant();
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return File(stream, DocumentStorage.ContentTypes.GetValueOrDefault(ext, "application/octet-stream"), document.FileName);
    }

    [HttpDelete("documents/{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var document = await db.LoadDocuments.Include(d => d.Load).FirstOrDefaultAsync(d => d.Id == id, ct)
            ?? throw DomainException.NotFound("That document does not exist.");
        var (_, viewer) = await access.GetContractAsync(document.Load.ContractId, ownerOnly: false, ct);

        if (!viewer.IsContractOwner && document.UploadedById != viewer.UserId)
            throw DomainException.Forbidden("Only the person who uploaded a file, or the shipper, can delete it.");

        db.LoadDocuments.Remove(document);
        await db.SaveChangesAsync(ct);
        storage.Delete(document.StoredFileName);

        await notifier.LoadChangedAsync(document.Load.ContractId, document.LoadId);
        return NoContent();
    }
}
