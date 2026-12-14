import { runFinanceRepositoryContract } from '../financeRepository.contract';
import { InMemoryFinanceRepository } from './inMemoryFinanceRepository';

runFinanceRepositoryContract('InMemory', async () => new InMemoryFinanceRepository());
