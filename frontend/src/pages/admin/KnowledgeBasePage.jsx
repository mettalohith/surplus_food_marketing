import { useCallback, useEffect, useRef, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import { StatCard, StatusBadge, Button, DashboardSkeleton } from '../../components/ui';
import aiService from '../../services/aiService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';

export const KnowledgeBasePage = () => {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [latestEval, setLatestEval] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [title, setTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [category, setCategory] = useState('platform_guide');
  const [isOfficialGuidance, setIsOfficialGuidance] = useState(false);
  const [file, setFile] = useState(null);
  const [rawText, setRawText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadResult, setUploadResult] = useState(null);
  const [authDiag, setAuthDiag] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(false);
  const fileInputRef = useRef(null);
  const [seeding, setSeeding] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluateLLM, setEvaluateLLM] = useState(true);
  const [showFailuresOnly, setShowFailuresOnly] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [kbRes, evalRes] = await Promise.all([
        aiService.getKnowledgeBase(),
        aiService.getLatestRagEvaluation().catch(() => null),
      ]);
      setDocuments(kbRes.data?.documents || []);
      setSummary(kbRes.data?.summary || null);
      setLatestEval(evalRes?.data?.latestRun || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load knowledge base documents.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleFileChange = (e) => {
    setUploadError('');
    const chosen = e.target.files?.[0] || null;
    if (!chosen) {
      setFile(null);
      return;
    }
    if (chosen.size > 15 * 1024 * 1024) {
      setUploadError('Selected file exceeds the 15MB maximum limit.');
      setFile(null);
      e.target.value = '';
      return;
    }
    if (!/\.(pdf|txt|md)$/i.test(chosen.name)) {
      setUploadError('Invalid file format. Please upload a .pdf, .txt, or .md file.');
      setFile(null);
      e.target.value = '';
      return;
    }
    setFile(chosen);
  };

  const handleTestGeminiAuth = async () => {
    setCheckingAuth(true);
    try {
      const res = await aiService.testAuth();
      setAuthDiag(res.data || null);
      if (res.data?.authStatus === 'ok') {
        showToast('Gemini authentication verified successfully!', 'success');
      } else {
        showToast(res.data?.diagnosticMessage || 'Gemini authentication check failed.', 'warning');
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to verify Gemini authentication.'), 'error');
    } finally {
      setCheckingAuth(false);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (uploading) return;
    setUploadError('');
    setUploadResult(null);

    if (!file && !rawText.trim()) {
      const msg = 'Select a PDF/TXT/MD file or paste document text directly.';
      setUploadError(msg);
      showToast(msg, 'warning');
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('sourceUrl', sourceUrl.trim());
      fd.append('category', category);
      fd.append('isOfficialGuidance', String(category === 'demo_test' ? false : isOfficialGuidance));
      if (file) {
        fd.append('document', file);
      }
      if (rawText.trim()) {
        fd.append('rawText', rawText.trim());
      }

      const res = await aiService.uploadKnowledgeDoc(fd);
      setUploadResult(res.data || null);
      showToast(
        res.data?.usedFallback
          ? 'Ingested using pasted fallback text after PDF extraction found no selectable text.'
          : `Document indexed (${res.data?.chunkCount || 0} chunks)!`,
        'success'
      );
      setTitle('');
      setSourceUrl('');
      setFile(null);
      setRawText('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      loadData();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to ingest knowledge document.');
      setUploadError(msg);
      showToast(msg, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      const res = await aiService.seedDefaultKnowledgeBase();
      const added = (res.data?.results || []).filter((r) => r.status === 'indexed').length;
      showToast(
        added > 0
          ? `Indexed ${added} new reference document(s) into the vector store.`
          : 'All official & platform reference documents are already indexed.',
        'success'
      );
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to index reference documents.'), 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleRunEvaluation = async () => {
    setEvaluating(true);
    try {
      const res = await aiService.evaluateRag({
        topK: 5,
        evaluateLLM,
        maxLlmSamples: 10,
      });
      setLatestEval(res.data?.evaluationRun || null);
      showToast('32-question RAG evaluation completed with measured metrics.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'RAG evaluation failed.'), 'error');
    } finally {
      setEvaluating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await aiService.deleteKnowledgeDoc(deleteTarget._id);
      showToast('Document and its vector chunks deleted.', 'success');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete document.'), 'error');
    }
  };

  const metrics = latestEval?.metrics;
  const visibleCases = (latestEval?.caseResults || []).filter((c) =>
    showFailuresOnly ? !c.passed : true
  );

  return (
    <PortalLayout
      portalType="admin"
      title="RAG Knowledge Base & Evaluation"
      headerRight={
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            loading={checkingAuth}
            leftIcon="verified_user"
            onClick={handleTestGeminiAuth}
          >
            Test Gemini Auth
          </Button>
          <Button
            variant="outline"
            size="sm"
            loading={seeding}
            leftIcon="library_add"
            onClick={handleSeedDefaults}
          >
            Sync Reference Docs
          </Button>
          <Button
            variant="forest"
            size="sm"
            loading={evaluating}
            leftIcon="analytics"
            onClick={handleRunEvaluation}
          >
            Run 32-Q RAG Eval
          </Button>
        </div>
      }
    >
      <ErrorBanner message={error} onRetry={loadData} />

      {authDiag && (
        <div
          className={`rounded-lg border p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm text-body-sm ${
            authDiag.authStatus === 'ok'
              ? 'bg-success-container/70 border-primary/30 text-on-success-container'
              : 'bg-warning-container border-accent text-on-warning-container'
          }`}
        >
          <div>
            <strong>Gemini Auth Diagnostic:</strong> {authDiag.diagnosticMessage} (Key configured:{' '}
            {authDiag.keyConfigured ? 'Yes' : 'No'} • Key format:{' '}
            {authDiag.keyFormatValid ? 'Valid key format' : 'Invalid/placeholder'} • Model:{' '}
            <code>{authDiag.model}</code>)
          </div>
          <StatusBadge
            status={authDiag.authStatus === 'ok' ? 'completed' : 'failed'}
            label={authDiag.authStatus.replace(/_/g, ' ')}
          />
        </div>
      )}

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <>
          {/* System Telemetry Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <StatCard
              icon="menu_book"
              label="Indexed Documents"
              value={summary?.totalDocuments ?? documents.length}
              hint={`Vector store: ${summary?.vectorBackend || 'cosine_vectors'}`}
            />
            <StatCard
              variant="sage"
              icon="segment"
              label="Indexed Vector Chunks"
              value={summary?.totalChunks ?? 0}
              hint={`Embedding: ${summary?.embeddingModel || 'unconfigured'}`}
            />
            <StatCard
              icon="psychology"
              label="LLM Provider & Model"
              value={summary?.llmModel || 'Unconfigured'}
              hint={`Status: ${summary?.configured ? 'Ready' : 'Missing API Key'}`}
            />
            <StatCard
              variant="forest"
              icon="fact_check"
              label="Retrieval Hit Rate"
              value={metrics ? Math.round((metrics.retrievalHitRate || 0) * 100) : 0}
              suffix="%"
              hint={
                metrics
                  ? `MRR ${metrics.mrr} • ${metrics.failedCount} failed cases`
                  : 'Run evaluation to measure'
              }
            />
          </section>

          {/* RAG Evaluation Metrics Dashboard */}
          <section className="bg-surface border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
              <div>
                <h2 className="font-headline text-title-lg text-on-surface">
                  Genuine RAG &amp; Food Safety Advisor Evaluation
                </h2>
                <p className="text-body-sm text-on-surface-variant">
                  Executes the 32-question dataset across food storage, temperature zones, cooked rice, dairy, packaging, allergens, NGO handover, safety-certification refusal, and prompt injection.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-body-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={evaluateLLM}
                  onChange={(e) => setEvaluateLLM(e.target.checked)}
                  className="rounded text-primary focus:ring-primary"
                />
                <span>Include live LLM generation &amp; citation check</span>
              </label>
            </div>

            {metrics ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-gutter-sm text-body-sm">
                  <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                    <span className="text-on-surface-variant block">Precision@{latestEval.topK}</span>
                    <strong className="font-headline text-title-lg text-primary tabular-nums">
                      {(metrics.precisionAtK * 100).toFixed(1)}%
                    </strong>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                    <span className="text-on-surface-variant block">Recall@{latestEval.topK}</span>
                    <strong className="font-headline text-title-lg text-primary tabular-nums">
                      {(metrics.recallAtK * 100).toFixed(1)}%
                    </strong>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                    <span className="text-on-surface-variant block">MRR / Context Score</span>
                    <strong className="font-headline text-title-lg text-on-surface tabular-nums">
                      {metrics.mrr} / {metrics.avgContextRelevance}
                    </strong>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                    <span className="text-on-surface-variant block">Grounded / Citations</span>
                    <strong className="font-headline text-title-lg text-primary-forest tabular-nums">
                      {latestEval.evaluateLLM
                        ? `${(metrics.groundedAnswerRate * 100).toFixed(0)}% / ${(
                            metrics.citationAccuracy * 100
                          ).toFixed(0)}%`
                        : 'Retrieval Only'}
                    </strong>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                    <span className="text-on-surface-variant block">Avg Latency (Ret / Gen)</span>
                    <strong className="font-headline text-title-lg text-on-surface tabular-nums">
                      {metrics.avgRetrievalLatencyMs}ms / {metrics.avgGenerationLatencyMs}ms
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm">
                  <span className="text-on-surface-variant">
                    Last run: {formatDateTime(latestEval.createdAt)} • {metrics.totalCases} cases (
                    {metrics.inScopeCases} domain + {metrics.adversarialCases} guardrails) •{' '}
                    <strong className={metrics.failedCount > 0 ? 'text-error' : 'text-primary'}>
                      {metrics.failedCount} failed
                    </strong>
                  </span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showFailuresOnly}
                      onChange={(e) => setShowFailuresOnly(e.target.checked)}
                      className="rounded text-primary focus:ring-primary"
                    />
                    <span>Show failed cases only</span>
                  </label>
                </div>

                <div className="overflow-x-auto border border-outline-variant rounded-lg max-h-96 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-body-sm">
                    <thead className="bg-surface-container-low border-b border-outline-variant sticky top-0">
                      <tr>
                        <th className="px-3 py-2 font-label text-label-sm">ID</th>
                        <th className="px-3 py-2 font-label text-label-sm">Topic</th>
                        <th className="px-3 py-2 font-label text-label-sm">P@K / RR</th>
                        <th className="px-3 py-2 font-label text-label-sm">Status</th>
                        <th className="px-3 py-2 font-label text-label-sm">Details / Sources</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {visibleCases.map((c) => (
                        <tr key={c.caseId}>
                          <td className="px-3 py-2 font-mono font-semibold">{c.caseId}</td>
                          <td className="px-3 py-2 capitalize">{c.topic.replace(/_/g, ' ')}</td>
                          <td className="px-3 py-2 tabular-nums">
                            {c.precisionAtK} / {c.reciprocalRank}
                          </td>
                          <td className="px-3 py-2">
                            <StatusBadge
                              status={c.passed ? 'completed' : 'failed'}
                              label={c.passed ? 'Pass' : 'Fail'}
                            />
                          </td>
                          <td className="px-3 py-2 text-on-surface-variant">
                            {c.failureReason ? (
                              <span className="text-error">{c.failureReason}</span>
                            ) : (
                              <span>{c.retrievedSources?.slice(0, 2).join(', ') || 'Safe refusal'}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="text-body-sm text-on-surface-variant">
                No RAG evaluation runs recorded yet. Click <strong>Run 32-Q RAG Eval</strong> above to benchmark retrieval and LLM grounding against indexed documents.
              </p>
            )}
          </section>

          {/* Upload & Indexed Document Library */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <form
              onSubmit={handleUpload}
              className="lg:col-span-5 bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm"
            >
              <h2 className="font-headline text-title-lg text-on-surface">
                Upload Official / Platform Document
              </h2>
              <p className="text-body-sm text-on-surface-variant">
                PDFs and text guides are extracted, sanitized against prompt injection, deduplicated by content hash, chunked, embedded, and indexed in the vector database.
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
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    setCategory(nextCat);
                    if (nextCat === 'demo_test') {
                      setIsOfficialGuidance(false);
                    }
                  }}
                  className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
                >
                  <option value="platform_guide">SurplusGuard Platform Guide</option>
                  <option value="fssai_guidelines">Official FSSAI Guidelines</option>
                  <option value="food_hygiene">Food Hygiene &amp; Handling</option>
                  <option value="storage_temperature">Storage &amp; Temperature</option>
                  <option value="allergens_labeling">Allergens &amp; Labeling</option>
                  <option value="donation_guidelines">Food Donation Guidelines</option>
                  <option value="policy_faq">Policies &amp; FAQs</option>
                  <option value="demo_test">Demo / Test Document (Unverified)</option>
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
                  disabled={category === 'demo_test'}
                  checked={category === 'demo_test' ? false : isOfficialGuidance}
                  onChange={(e) => setIsOfficialGuidance(e.target.checked)}
                  className="rounded text-primary focus:ring-primary disabled:opacity-50"
                />
                <span>
                  Mark as Official Food Safety Authority Guidance
                  {category === 'demo_test' && ' (disabled for Demo/Test documents)'}
                </span>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Upload PDF / TXT / MD (up to 15MB)
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                  onChange={handleFileChange}
                  className="text-body-sm"
                />
                {file && (
                  <span className="text-label-sm text-on-surface-variant">
                    Selected: {file.name} ({(file.size / 1024).toFixed(1)} KB)
                  </span>
                )}
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Or Paste Document Text Directly (also used as fallback if PDF has no selectable text)
                </span>
                <textarea
                  rows={4}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Paste guideline text or fallback text..."
                  className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
                />
              </label>

              {uploadError && (
                <div className="bg-error-container text-on-error-container rounded p-gutter-sm text-body-sm">
                  {uploadError}
                </div>
              )}

              {uploadResult && (
                <div className="bg-success-container/70 text-on-success-container rounded p-gutter-sm text-body-sm">
                  <strong>Indexed cleanly:</strong> {uploadResult.extractedTextLength || 0} characters
                  extracted • {uploadResult.chunkCount || 0} vector chunks stored (
                  {uploadResult.extractionMethod}).
                  {uploadResult.usedFallback && (
                    <span className="block mt-1 font-medium">{uploadResult.fallbackNotice}</span>
                  )}
                </div>
              )}

              <Button type="submit" variant="primary" loading={uploading} disabled={uploading}>
                {uploading ? 'Extracting, Embedding & Indexing...' : 'Ingest & Index Document'}
              </Button>
            </form>

            <div className="lg:col-span-7 flex flex-col gap-gutter-md">
              {documents.length === 0 ? (
                <EmptyState
                  icon="menu_book"
                  title="No documents indexed yet"
                  description="Upload official FSSAI PDFs or click Sync Reference Docs to index the food-safety knowledge base."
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
                            <StatusBadge status="verified" label="Official" />
                          )}
                          <StatusBadge
                            status={doc.status === 'indexed' ? 'completed' : doc.status}
                            label={`${doc.status} (${doc.chunkCount} chunks)`}
                          />
                        </div>
                        <p className="text-body-sm text-on-surface-variant mt-1">
                          {doc.fileName} • {doc.category.replace(/_/g, ' ')} •{' '}
                          {doc.embeddingDimension ? `${doc.embeddingDimension}d • ` : ''}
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
        </>
      )}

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
