import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import CustomerLayout from '../../layouts/CustomerLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import marketplacePlusService from '../../services/marketplacePlusService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

export const GroupOrdersPage = () => {
  const { groupCode: paramCode } = useParams();
  const { showToast } = useToast();

  const [groups, setGroups] = useState([]);
  const [lookupCode, setLookupCode] = useState(paramCode || '');
  const [lookedUpGroup, setLookedUpGroup] = useState(null);
  const [joinQty, setJoinQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadMyGroups = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await marketplacePlusService.getMyGroupOrders();
      setGroups(res.data?.groupOrders || []);
      if (paramCode) {
        const lookupRes = await marketplacePlusService.getGroupOrderByCode(paramCode);
        setLookedUpGroup(lookupRes.data?.groupOrder || null);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load group orders.'));
    } finally {
      setLoading(false);
    }
  }, [paramCode]);

  useEffect(() => {
    loadMyGroups();
  }, [loadMyGroups]);

  const handleFindByCode = async (e) => {
    e.preventDefault();
    if (!lookupCode.trim()) return;
    try {
      const res = await marketplacePlusService.getGroupOrderByCode(lookupCode.trim());
      setLookedUpGroup(res.data?.groupOrder || null);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Group code not found.'), 'error');
      setLookedUpGroup(null);
    }
  };

  const handleJoin = async (code) => {
    try {
      await marketplacePlusService.joinGroupOrder(code, Number(joinQty));
      showToast('Joined group order! Quantity reserved.', 'success');
      setLookedUpGroup(null);
      loadMyGroups();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to join group order.'), 'error');
    }
  };

  const handleLeave = async (id) => {
    try {
      await marketplacePlusService.leaveGroupOrder(id);
      showToast('Left group order and restored reserved quantity.', 'info');
      loadMyGroups();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to leave group order.'), 'error');
    }
  };

  return (
    <CustomerLayout>
      <div className="max-w-5xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        <div>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            Community Group Orders
          </h1>
          <p className="text-body-md text-on-surface-variant">
            Share a group code with friends or neighbors to combine surplus food pickups from the
            same restaurant.
          </p>
        </div>

        {/* Join by Shareable Code */}
        <form
          onSubmit={handleFindByCode}
          className="bg-surface border border-outline-variant rounded-lg p-gutter-md flex flex-wrap items-center gap-gutter-sm"
        >
          <input
            type="text"
            value={lookupCode}
            onChange={(e) => setLookupCode(e.target.value)}
            placeholder="Enter Group Code (e.g. GRP-20261216-A1B2C3)"
            className="flex-1 min-w-[220px] rounded border border-outline-variant px-gutter-md py-2 text-body-sm font-mono"
          />
          <button
            type="submit"
            className="bg-primary text-on-primary px-gutter-md py-2 rounded font-label text-label-md hover:bg-on-primary-container"
          >
            Find Group Order
          </button>
        </form>

        {lookedUpGroup && (
          <section className="bg-primary-container/30 border-2 border-primary rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <span className="font-mono text-mono-md font-semibold text-primary">
                  {lookedUpGroup.groupCode}
                </span>
                <h2 className="font-headline text-title-lg text-on-surface">
                  {lookedUpGroup.foodNameSnapshot} — {lookedUpGroup.restaurantId?.restaurantName}
                </h2>
                <p className="text-body-sm text-on-surface-variant">
                  {formatCurrency(lookedUpGroup.unitPrice)} each • Total reserved:{' '}
                  {lookedUpGroup.totalQuantity} • Remaining available:{' '}
                  {lookedUpGroup.foodListingId?.quantityAvailable ?? 0}
                </p>
              </div>
              {lookedUpGroup.status === 'open' && (
                <div className="flex items-center gap-gutter-sm">
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, lookedUpGroup.foodListingId?.quantityAvailable || 1)}
                    value={joinQty}
                    onChange={(e) => setJoinQty(e.target.value)}
                    className="w-20 rounded border border-outline-variant px-2 py-2 text-body-sm tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => handleJoin(lookedUpGroup.groupCode)}
                    className="bg-primary text-on-primary px-gutter-md py-2 rounded font-label text-label-md"
                  >
                    Join Group
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        <ErrorBanner message={error} onRetry={loadMyGroups} />

        {loading ? (
          <LoadingSpinner label="Loading your community group orders..." />
        ) : groups.length === 0 ? (
          <EmptyState
            icon="groups"
            title="No community group orders yet"
            description="Open any discounted food item in Explore Food and click 'Start Group Order' to invite others."
            actionLabel="Explore Surplus Food"
            actionTo="/explore"
          />
        ) : (
          <div className="flex flex-col gap-gutter-md">
            {groups.map((grp) => (
              <article
                key={grp._id}
                className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                  <div>
                    <div className="flex items-center gap-gutter-sm">
                      <span className="font-mono text-mono-md font-semibold text-primary">
                        {grp.groupCode}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-surface-container font-label text-label-sm capitalize">
                        {grp.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <h2 className="font-headline text-title-lg text-on-surface mt-1">
                      {grp.foodNameSnapshot} — {grp.restaurantId?.restaurantName}
                    </h2>
                    <p className="text-body-sm text-on-surface-variant">
                      Total: {grp.totalQuantity} items ({formatCurrency(grp.totalAmount)}) •
                      Created {formatDateTime(grp.createdAt)}
                      {grp.foodListingId?.pickupDeadline
                        ? ` • Deadline ${formatDateTime(grp.foodListingId.pickupDeadline)}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(
                          `${window.location.origin}/group-orders/${grp.groupCode}`
                        );
                        showToast('Shareable group link copied!', 'success');
                      }}
                      className="px-3 py-1.5 rounded border border-primary text-primary font-label text-label-sm hover:bg-primary-container"
                    >
                      Copy Share Link
                    </button>
                    {grp.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => handleLeave(grp._id)}
                        className="px-3 py-1.5 rounded border border-error text-error font-label text-label-sm hover:bg-error-container"
                      >
                        Leave Group
                      </button>
                    )}
                  </div>
                </div>

                <div className="border-t border-outline-variant pt-gutter-sm">
                  <span className="font-label text-label-sm text-on-surface-variant block mb-1">
                    Participants ({grp.members?.length || 0})
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-body-sm">
                    {grp.members?.map((m, idx) => (
                      <div
                        key={idx}
                        className="p-2 rounded bg-surface-container-low border border-outline-variant flex justify-between"
                      >
                        <span>
                          {m.name} ({m.quantity} qty)
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(m.subtotal)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </CustomerLayout>
  );
};

export default GroupOrdersPage;
