import mongoose from 'mongoose';
import '../mongoose-config';

const AdmitCardSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Please provide a AdmitCard title'],
    trim: true,
  },
  description: {
    type: String,
    required: [true, 'Please provide a AdmitCard description'],
  },
  organization: {
    type: String,
    required: [true, 'Please provide an organization name'],
  },
  location: {
    type: String,
    required: [true, 'Please provide a location'],
  },
  salary: {
    type: String,
    required: false,
  },
  requirements: {
    type: [String],
    default: [],
  },
  applicationDeadline: {
    type: Date,
    required: [true, 'Please provide an application deadline'],
  },
  category: {
    type: String,
    required: [true, 'Please provide a AdmitCard category'],
  },
  downloadAdmitcardLink: {
    type: String,
    required: false,
  },
  status: {
    type: String,
    enum: ['draft', 'published', 'closed'],
    default: 'draft',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
  // Optional SEO overrides. Empty = automatic title/description (detail-titles.ts).
  seoTitle: { type: String, required: false, trim: true, maxlength: [60, 'SEO title must be at most 60 characters'] },
  metaDescription: { type: String, required: false, trim: true, maxlength: [160, 'Meta description must be at most 160 characters'] },
  // Groups posts about one exam (notification, admit card, answer key, result, mock test), e.g. "ssc-chsl-2026".
  examKey: { type: String, required: false, trim: true, lowercase: true, index: true, match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Exam key must be a lowercase slug such as ssc-chsl-2026'] },
});

const AdmitCard = mongoose.models.AdmitCard || mongoose.model('AdmitCard', AdmitCardSchema);

export default AdmitCard;