import { getPgPool } from '../config/supabase.js';
import { MemoryRepository } from './memoryRepository.js';
import { PostgresRepository } from './postgresRepository.js';
import { Repository } from './repository.js';

export function createRepository(): Repository {
  const pool = getPgPool();
  if (pool) {
    return new PostgresRepository(pool);
  }
  return new MemoryRepository();
}

export * from './repository.js';
export { MemoryRepository } from './memoryRepository.js';
export { PostgresRepository } from './postgresRepository.js';
