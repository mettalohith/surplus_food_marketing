import { useState } from 'react';
import { Modal, Select, Textarea, Button } from './ui';
import ImageUploader from './ImageUploader';
import complaintService from '../services/complaintService';
import { uploadImageToCloudinary } from '../services/uploadService';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage } from '../services/api';

export const ReportIssueModal = ({
  open,
  onClose,
  title = 'Report Food Safety or Marketplace Issue',
  relatedOrderId,
  relatedListingId,
  relatedDonationId,
  onSubmitted,
}) => {
  const { showToast } = useToast();
  const [category, setCategory] = useState('food_quality');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!description.trim()) return;
    setSubmitting(true);
    try {
      const fd = new FormData();
      if (relatedOrderId) fd.append('relatedOrderId', relatedOrderId);
      if (relatedListingId) fd.append('relatedListingId', relatedListingId);
      if (relatedDonationId) fd.append('relatedDonationId', relatedDonationId);
      fd.append('category', category);
      fd.append('description', description.trim());
      const uploadedUrls = [];
      const uploadedMeta = [];
      for (const f of files) {
        const res = await uploadImageToCloudinary(f, 'surplusguard/complaints');
        if (res.fallbackToMultipart) {
          fd.append('evidenceImages', f);
        } else {
          uploadedUrls.push(res.url);
          uploadedMeta.push(res.metadata);
        }
      }
      if (uploadedUrls.length > 0) {
        fd.append('evidenceImages', JSON.stringify(uploadedUrls));
        fd.append('evidenceImageMetadata', JSON.stringify(uploadedMeta));
      }
      await complaintService.create(fd);
      showToast('Report submitted for administrator investigation.', 'success');
      setDescription('');
      setFiles([]);
      onSubmitted?.();
      onClose?.();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to submit report.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle="Our safety team reviews every report and can suspend listings pending investigation."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
        <Select
          label="Issue Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="food_quality">Food Quality / Freshness Concern</option>
          <option value="incorrect_info">Incorrect Food Information / Allergens</option>
          <option value="restaurant_behavior">Restaurant Behaviour</option>
          <option value="ngo_behavior">NGO Behaviour</option>
          <option value="missed_pickup">Missed Pickup</option>
          <option value="hygiene">Hygiene &amp; Packaging Issue</option>
          <option value="incorrect_quantity">Incorrect Quantity / Missing Items</option>
          <option value="pickup_issue">Pickup Coordination Issue</option>
          <option value="fraud">Misleading Price or Suspicious Listing</option>
          <option value="no_show">No-Show / Counter Unavailable</option>
          <option value="other">Other</option>
        </Select>

        <Textarea
          label="Describe the issue"
          required
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Provide clear details about food temperature, packaging, allergen labeling, or pickup..."
        />

        <ImageUploader
          label="Evidence Photos (optional, up to 5)"
          multiple
          onFileSelect={(selected) => setFiles(Array.isArray(selected) ? selected : [selected])}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={submitting}>
            Submit Report
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default ReportIssueModal;
