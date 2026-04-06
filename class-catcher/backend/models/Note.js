const mongoose = require("mongoose");

const noteSectionsSchema = new mongoose.Schema(
  {
    concepts: [String],
    definitions: [String],
    formulas: [String],
    problems: [String],
    qa: [String],
    homework: [String],
    revision: [String],
  },
  { _id: false }
);

const analysisSchema = new mongoose.Schema(
  {
    subject: String,
    type: String,
    has_formulas: Boolean,
    has_problems: Boolean,
    has_questions: Boolean,
    has_homework: Boolean,
  },
  { _id: false }
);

const noteSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      default: "Untitled Lecture",
    },
    topic: {
      type: String,
      default: "",
    },
    sections: {
      type: noteSectionsSchema,
      default: () => ({}),
    },
    formatted_markdown: {
      type: String,
      default: "",
    },
    transcript: {
      type: String,
      default: "",
    },
    analysis: {
      type: analysisSchema,
      default: () => ({}),
    },
    audio_filename: {
      type: String,
      default: "",
    },
    duration: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Text index for search
noteSchema.index({
  title: "text",
  topic: "text",
  formatted_markdown: "text",
  transcript: "text",
});

module.exports = mongoose.model("Note", noteSchema);
