import { useId, useState, type FormEvent } from 'react'
import { useToast } from '../context/ToastContext'
import { useDeleteDocument, useUploadDocument } from '../hooks/mutations'
import { errorMessage, fieldErrorsOf } from '../hooks/useErrorMessage'
import { api } from '../lib/api'
import { formatDate, formatFileSize } from '../lib/format'
import { DOCUMENT_LABEL, DOCUMENT_TYPES } from '../lib/meta'
import { documentSchema, validate } from '../lib/schemas'
import type { DocumentType, LoadDetail, LoadDocument } from '../lib/types'
import { Button, buttonClass } from './Button'
import { ConfirmDialog } from './ConfirmDialog'
import { InlineError } from './Feedback'
import { SelectField } from './FormFields'

/** The files attached to a load (rate confirmation, bill of lading, proof of delivery), with upload and download. */
export function DocumentList({ detail }: { detail: LoadDetail }) {
  const { load, documents } = detail
  const toast = useToast()
  const deleteDocument = useDeleteDocument()
  const [deleting, setDeleting] = useState<LoadDocument | null>(null)
  const [deleteError, setDeleteError] = useState('')

  const confirmDelete = () => {
    if (!deleting) return
    setDeleteError('')
    deleteDocument.mutate(deleting.id, {
      onSuccess: () => {
        toast.success(`${deleting.fileName} deleted.`)
        setDeleting(null)
      },
      onError: (error) => setDeleteError(errorMessage(error)),
    })
  }

  return (
    <section aria-labelledby="documents-heading">
      <h2 id="documents-heading" className="text-[15px] font-semibold text-ink">
        Documents
      </h2>

      {documents.length === 0 ? (
        <p className="mt-2 text-sm text-ink-2">
          No documents yet. Upload the rate confirmation, bill of lading, or proof of delivery.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {documents.map((doc) => (
            <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{doc.fileName}</p>
                <p className="text-xs text-ink-2">
                  {DOCUMENT_LABEL[doc.type]} · {formatFileSize(doc.sizeBytes)} · {doc.uploadedByName} · {formatDate(doc.uploadedAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={api.documents.downloadUrl(doc.id)}
                  className={buttonClass('secondary', 'sm')}
                  aria-label={`Download ${doc.fileName}`}
                >
                  Download
                </a>
                {doc.canDelete && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="!text-danger hover:!bg-danger/10"
                    aria-label={`Delete ${doc.fileName}`}
                    onClick={() => {
                      setDeleteError('')
                      setDeleting(doc)
                    }}
                  >
                    Delete
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <UploadForm loadId={load.id} />

      <ConfirmDialog
        open={deleting !== null}
        title="Delete this document?"
        confirmLabel="Delete document"
        busy={deleteDocument.isPending}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      >
        <p>
          <strong>{deleting?.fileName}</strong> will be removed from this load for everyone on the contract.
        </p>
      </ConfirmDialog>
    </section>
  )
}

function UploadForm({ loadId }: { loadId: number }) {
  const toast = useToast()
  const upload = useUploadDocument()
  const fileId = useId()
  const [type, setType] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [inputKey, setInputKey] = useState(0) // changing the key clears the browser's file input
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    setFormError('')

    // Check the file in the browser first: a wrong type or an oversized file never leaves the computer.
    const result = validate(documentSchema, { type, file })
    if (result.errors) {
      setErrors(result.errors)
      return
    }
    setErrors({})

    upload.mutate(
      { loadId, type: result.data.type as DocumentType, file: result.data.file },
      {
        onSuccess: () => {
          toast.success(`${result.data.file.name} uploaded.`)
          setType('')
          setFile(null)
          setInputKey((k) => k + 1)
        },
        onError: (error) => {
          const fields = fieldErrorsOf(error)
          setErrors(fields)
          if (!('file' in fields) && !('type' in fields)) {
            setFormError(errorMessage(error))
          }
          toast.error(fields.file ?? fields.type ?? errorMessage(error))
        },
      },
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-4 space-y-3 rounded-2xl bg-fill p-4">
      <h3 className="text-[13px] font-semibold text-ink">Upload a document</h3>
      <SelectField
        label="Document type"
        value={type}
        onChange={setType}
        options={DOCUMENT_TYPES.map((t) => ({ value: t, label: DOCUMENT_LABEL[t] }))}
        placeholder="Choose a type"
        error={errors.type}
        required
      />
      <div>
        <label htmlFor={fileId} className="mb-1.5 block text-[13px] font-medium text-ink-2">
          File
          <span aria-hidden className="ml-0.5 text-danger">
            *
          </span>
        </label>
        <input
          key={inputKey}
          id={fileId}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          aria-invalid={!!errors.file}
          aria-describedby={`${fileId}-hint${errors.file ? ` ${fileId}-error` : ''}`}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="block w-full text-sm text-ink-2 file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-surface file:px-3.5 file:py-1.5 file:text-[13px] file:font-medium file:text-ink"
        />
        <p id={`${fileId}-hint`} className="mt-1 text-xs text-ink-3">
          PDF, PNG or JPG, up to 5 MB
        </p>
        {errors.file && (
          <p id={`${fileId}-error`} role="alert" className="mt-1 text-sm text-danger">
            {errors.file}
          </p>
        )}
      </div>
      {formError && <InlineError>{formError}</InlineError>}
      <Button type="submit" size="sm" loading={upload.isPending}>
        Upload
      </Button>
    </form>
  )
}
