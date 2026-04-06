import axios from "axios";

const api = axios.create({
  baseURL: "/api",
  timeout: 600000, // 10 minutes for long processing
});

// Upload audio file and process
export const processRecording = async (audioBlob, duration, onProgress) => {
  const formData = new FormData();
  formData.append("audio", audioBlob, "recording.webm");
  formData.append("duration", String(duration));

  const response = await api.post("/recordings/process", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (e) => {
      if (onProgress && e.total) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    },
  });
  return response.data;
};

// Get all notes (paginated)
export const getNotes = async (page = 1, limit = 20) => {
  const response = await api.get("/notes", { params: { page, limit } });
  return response.data;
};

// Get single note by ID
export const getNoteById = async (id) => {
  const response = await api.get(`/notes/${id}`);
  return response.data;
};

// Search notes
export const searchNotes = async (query) => {
  const response = await api.get("/notes/search", { params: { q: query } });
  return response.data;
};

// Delete a note
export const deleteNote = async (id) => {
  const response = await api.delete(`/notes/${id}`);
  return response.data;
};

export default api;
