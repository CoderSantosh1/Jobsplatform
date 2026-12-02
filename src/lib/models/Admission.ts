import mongoose from 'mongoose';
import '../mongoose-config';

const admissionSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
  },
  organization: {
    type: String,
    required: true,
  },
  content: {
    type: String,
    required: true,
  },
  postedDate: {
    type: Date,
    default: Date.now,
  },
  status: {
    type: String,
    enum: ['draft', 'published'],
    default: 'published',
  },
  applicationDeadline: {
    type: Date,
    required: true,
  },
  category: {
    type: String,
    required: true,
  },
  requirements: {
    type: [String],
    default: [],
  },
  applicationLink: {
    type: String,
    required: true,
  },
  // Optional SEO overrides. Empty = automatic title/description (detail-titles.ts).
  seoTitle: { type: String, required: false, trim: true, maxlength: [60, 'SEO title must be at most 60 characters'] },
  metaDescription: { type: String, required: false, trim: true, maxlength: [160, 'Meta description must be at most 160 characters'] },
  // Groups posts about one exam (notification, admit card, answer key, result, mock test), e.g. "ssc-chsl-2026".
  examKey: { type: String, required: false, trim: true, lowercase: true, index: true, match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Exam key must be a lowercase slug such as ssc-chsl-2026'] },
});

const Admission = mongoose.models.Admission || mongoose.model('Admission', admissionSchema);

export default Admission;