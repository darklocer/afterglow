// One entry point for uploads: real storage in live mode, the browser demo otherwise.
import { LIVE } from './supabase';
import * as mock from './mockApi';
import { uploadFile } from './db';

export function uploadPhoto(file, onProgress, eventId) {
  return LIVE ? uploadFile(file, onProgress, eventId) : mock.uploadPhoto(file, onProgress);
}
