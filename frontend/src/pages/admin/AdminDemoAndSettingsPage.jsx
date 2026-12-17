import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import ConfirmDialog from '../../components/ConfirmDialog';
import { StatCard, StatusBadge, Button } from '../../components/ui';
import adminService from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../services/api';

export const AdminDemoAndSettingsPage = ({ mode = 'demo' }) => {
  const { showToast } = useToast();
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [confirmClean, setConfirmClean] = useState(false);
  const [error, setError] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminService.getDemoStatus();
      setStatusData(res.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load system & demo status.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleSeed = async (refresh = false) => {
    setWorking(true);
    try {
      await adminService.seedDemoData(refresh);
      showToast(
        refresh
          ? 'Demo dataset refreshed cleanly (admin & real accounts preserved).'
          : 'Idempotent demo seed ensured without duplicating existing accounts.',
        'success'
      );
      loadStatus();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to run demo seeder.'), 'error');
    } finally {
      setWorking(false);
    }
  };

  const handleClean = async () => {
    setWorking(true);
    try {
      await adminService.cleanDemoData();
      showToast('Non-admin demo records cleaned successfully.', 'info');
      setConfirmClean(false);
      loadStatus();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to clean demo records.'), 'error');
    } finally {
      setWorking(false);
    }
  };

  return (
    <PortalLayout
      portalType="admin"
      title={mode === 'demo' ? 'Demo Data Management' : 'System Settings'}
      headerRight={
        statusData && (
          <StatusBadge
            status={statusData.demoMode ? 'demo_verified' : 'verified'}
            label={statusData.demoMode ? 'DEMO_MODE=true' : 'Production Mode'}
            icon={statusData.demoMode ? 'science' : 'verified_user'}
          />
        )
      }
    >
      <ErrorBanner message={error} onRetry={loadStatus} />

      {loading ? (
        <LoadingSpinner label="Checking platform configuration..." />
      ) : mode === 'demo' ? (
        <>
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-gutter-md">
            <StatCard
              variant="sage"
              icon="storefront"
              label="Demo Restaurants"
              value={statusData?.demoCounts?.restaurants ?? 0}
            />
            <StatCard
              variant="sage"
              icon="volunteer_activism"
              label="Demo NGOs"
              value={statusData?.demoCounts?.ngos ?? 0}
            />
            <StatCard
              icon="group"
              label="Demo Customers"
              value={statusData?.demoCounts?.customers ?? 0}
            />
            <StatCard
              icon="inventory_2"
              label="Demo Listings"
              value={statusData?.demoCounts?.listings ?? 0}
            />
            <StatCard
              icon="shopping_bag"
              label="Demo Orders"
              value={statusData?.demoCounts?.orders ?? 0}
            />
            <StatCard
              variant="forest"
              icon="local_shipping"
              label="Demo Donations"
              value={statusData?.demoCounts?.donations ?? 0}
            />
          </section>

          <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-lg text-on-surface">
              Idempotent Demo Ecosystem Actions
            </h2>
            <p className="text-body-sm text-on-surface-variant">
              Seed or refresh prototype accounts, Vijayawada / Guntur / Mangalagiri / Tenali NGOs,
              surplus listings, orders, and donation requests. Administrator accounts and non-demo
              user records are always preserved.
            </p>
            <div className="flex flex-wrap gap-gutter-md">
              <Button disabled={working} onClick={() => handleSeed(false)}>
                Ensure Demo Dataset (Idempotent)
              </Button>
              <Button variant="secondary" disabled={working} onClick={() => handleSeed(true)}>
                Refresh Demo Dataset
              </Button>
              <Button variant="danger" disabled={working} onClick={() => setConfirmClean(true)}>
                Clean Non-Admin Demo Data
              </Button>
            </div>
          </section>
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
          <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-lg text-on-surface">Runtime Configuration</h2>
            <div className="flex flex-col gap-gutter-sm text-body-sm">
              <div className="flex items-center justify-between py-2 border-b border-outline-variant">
                <span className="text-on-surface-variant">Verification Mode</span>
                <StatusBadge
                  status={statusData?.demoMode ? 'demo_verified' : 'verified'}
                  label={statusData?.demoMode ? 'Demo Mode Enabled (DEMO_MODE=true)' : 'Strict Production'}
                />
              </div>
              <div className="flex items-center justify-between py-2 border-b border-outline-variant">
                <span className="text-on-surface-variant">MongoDB Atlas Connection</span>
                <StatusBadge
                  status={statusData?.dbConnected ? 'available' : 'failed'}
                  label={statusData?.dbConnected ? 'Connected' : 'Disconnected'}
                />
              </div>
              <div className="flex items-center justify-between py-2 border-b border-outline-variant">
                <span className="text-on-surface-variant">Google Gemini AI &amp; RAG</span>
                <StatusBadge
                  status={statusData?.llmConfigured ? 'available' : 'pending'}
                  label={statusData?.llmConfigured ? 'Configured' : 'API Key Missing'}
                />
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-on-surface-variant">Total Records</span>
                <span className="font-semibold">
                  {statusData?.totalCounts?.users ?? 0} Users • {statusData?.totalCounts?.listings ?? 0}{' '}
                  Listings
                </span>
              </div>
            </div>
          </section>

          <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-lg text-on-surface">
              Security &amp; Verification Safeguards
            </h2>
            <ul className="text-body-sm text-on-surface-variant list-disc pl-5 flex flex-col gap-1.5">
              <li>Role-based backend middleware strictly isolates admin, NGO, restaurant, and customer routes.</li>
              <li>Demo accounts are permanently tagged with <code>isDemo=true</code> and <code>demo_verified</code> badges — never represented as official FSSAI approvals.</li>
              <li>Setting <code>DEMO_MODE=false</code> immediately restricts demo accounts until admin approval.</li>
            </ul>
            <div className="flex flex-wrap gap-gutter-sm pt-2">
              <Link
                to="/admin/knowledge-base"
                className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-sm"
              >
                Manage RAG Knowledge Base
              </Link>
              <Link
                to="/admin/demo-data"
                className="px-gutter-md py-2 rounded border border-outline-variant font-label text-label-sm text-on-surface"
              >
                Open Demo Data Controls
              </Link>
            </div>
          </section>
        </div>
      )}

      <ConfirmDialog
        open={confirmClean}
        title="Clean Non-Admin Demo Records?"
        message="This deletes records marked isDemo=true (restaurants, NGOs, customers, listings, orders, and donations) while keeping admin and real accounts untouched."
        confirmLabel="Clean Demo Data"
        destructive
        loading={working}
        onCancel={() => setConfirmClean(false)}
        onConfirm={handleClean}
      />
    </PortalLayout>
  );
};

export default AdminDemoAndSettingsPage;
