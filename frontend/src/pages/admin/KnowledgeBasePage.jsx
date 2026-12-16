import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import aiService from '../../services/aiService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';

export const KnowledgeBasePage = () => {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [title, setTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [category, setCategory] = useState('fssai_guidelines');
  const [isOfficialGuidance, setIsOfficialGuidance] = useState(true);
  const [file, setFile] = useState(null);
  const [rawText, setRawText] = useState('');
  const [uploading, setUploading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await aiService.getKnowledgeBase();
      setDocuments(res.data?.documents || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load knowledge base documents.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file && !rawText.trim()) {
      showToast('Select a PDF/TXT/MD file or paste document text.', 'warning');
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('sourceUrl', sourceUrl);
      fd.append('category', category);
      fd.append('isOfficialGuidance', String(isOfficialGuidance));
      if (file) {
        fd.append('document', file);
      } else {
        fd.append('rawText', rawText);
      }

      await aiService.uploadKnowledgeDoc(fd);
      showToast('Document chunked, embedded, and indexed in vector store!', 'success');
      setTitle('');
      setSourceUrl('');
      setFile(null);
      setRawText('');
      loadDocuments();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to ingest knowledge document.'), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await aiService.deleteKnowledgeDoc(deleteTarget._id);
      showToast('Document and its vector chunks deleted.', 'success');
      setDeleteTarget(null);
      loadDocuments();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete document.'), 'error');
    }
  };

  return (
    <PortalLayout portalType="admin" title="RAG Knowledge Base Management">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <form
          onSubmit={handleUpload}
          className="lg:col-span-5 bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm"
        >
          <h2 className="font-headline text-title-lg text-on-surface">
            Upload Official / Platform Document
          </h2>
          <p className="text-body-sm text-on-surface-variant">
            PDFs and text guides are extracted, cleaned, chunked, embedded, and stored in the vector
            database for SurplusGuard AI &amp; Food Safety Advisor.
          </p>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Document Title</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="FSSAI Food Hygiene Guidelines 2026"
              className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
            >
              <option value="fssai_guidelines">Official FSSAI Guidelines</option>
              <option value="food_hygiene">Food Hygiene &amp; Handling</option>
              <option value="storage_temperature">Storage &amp; Temperature</option>
              <option value="allergens_labeling">Allergens &amp; Labeling</option>
              <option value="donation_guidelines">Food Donation Guidelines</option>
              <option value="platform_guide">SurplusGuard Platform Guide</option>
              <option value="policy_faq">Policies &amp; FAQs</option>
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Source URL (Optional)</span>
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://fssai.gov.in/..."
              className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
            />
          </label>

          <label className="inline-flex items-center gap-gutter-xs text-body-sm">
            <input
              type="checkbox"
              checked={isOfficialGuidance}
              onChange={(e) => setIsOfficialGuidance(e.target.checked)}
              className="rounded text-primary focus:ring-primary"
            />
            <span>Mark as Official Food Safety Authority Guidance</span>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">
              Upload PDF / TXT / MD (up to 15MB)
            </span>
            <input
              type="file"
              accept=".pdf,.txt,.md,application/pdf,text/plain"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="text-body-sm"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">
              Or Paste Document Text Directly
            </span>
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste guideline text if not uploading a PDF..."
              className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
            />
          </label>

          <button
            type="submit"
            disabled={uploading}
            className="bg-primary text-on-primary py-2.5 rounded font-label text-label-md hover:bg-on-primary-container disabled:opacity-60"
          >
            {uploading ? 'Chunking & Generating Embeddings...' : 'Ingest & Index Document'}
          </button>
        </form>

        <div className="lg:col-span-7 flex flex-col gap-gutter-md">
          <ErrorBanner message={error} onRetry={loadDocuments} />

          {loading ? (
            <LoadingSpinner label="Loading indexed knowledge documents..." />
          ) : documents.length === 0 ? (
            <EmptyState
              icon="menu_book"
              title="No documents indexed yet"
              description="Upload official FSSAI PDFs or SurplusGuard documentation to power RAG retrieval."
            />
          ) : (
            <div className="flex flex-col gap-gutter-sm">
              {documents.map((doc) => (
                <article
                  key={doc._id}
                  className="bg-surface border border-outline-variant rounded-lg p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md shadow-sm"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      <h3 className="font-headline text-title-md text-on-surface">{doc.title}</h3>
                      {doc.isOfficialGuidance && (
                        <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                          Official
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-surface-container font-label text-label-sm">
                        {doc.status} ({doc.chunkCount} chunks)
                      </span>
                    </div>
                    <p className="text-body-sm text-on-surface-variant mt-1">
                      {doc.fileName} • {doc.category.replace(/_/g, ' ')} •{' '}
                      {formatDateTime(doc.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(doc)}
                    className="px-gutter-md py-1.5 rounded border border-error text-error font-label text-label-sm hover:bg-error-container"
                  >
                    Remove
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Remove "${deleteTarget?.title}"?`}
        message="This deletes the document and all associated vector embeddings from the knowledge base."
        confirmLabel="Remove Document"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </PortalLayout>
  );
};

export default KnowledgeBasePage;
