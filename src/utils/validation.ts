/**
 * Validation utilities - re-exports from soundConfig (Zod-based)
 */

export { 
  BOUNDS,
  validateSoundConfig, 
  validateSoundConfigJSON,
  type ValidationResult,
} from '../types/soundConfig';

export { clamp } from './array';
