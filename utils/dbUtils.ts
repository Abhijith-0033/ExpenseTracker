import { initDatabase, getDatabase } from '../services/database';

/**
 * Utility wrapper for SQLite operations providing standardized error handling,
 * parameterization enforcement, and logging context.
 */

export async function executeQuery<T>(sql: string, params: any[] = []): Promise<T[]> {
    await initDatabase();
    const db = getDatabase();
    try {
        return await db.getAllAsync<T>(sql, params);
    } catch (error) {
        console.error(`[DB ERROR] Query execution failed: ${sql}`, error);
        throw new Error(`Database error executing query. See logs for details.`);
    }
}

export async function executeFirst<T>(sql: string, params: any[] = []): Promise<T | null> {
    await initDatabase();
    const db = getDatabase();
    try {
        return await db.getFirstAsync<T>(sql, params);
    } catch (error) {
        console.error(`[DB ERROR] Query (first) execution failed: ${sql}`, error);
        throw new Error(`Database error executing query. See logs for details.`);
    }
}

export async function executeRun(sql: string, params: any[] = []): Promise<number> {
    await initDatabase();
    const db = getDatabase();
    try {
        const result = await db.runAsync(sql, params);
        return result.lastInsertRowId;
    } catch (error) {
        console.error(`[DB ERROR] Run execution failed: ${sql}`, error);
        throw new Error(`Database error executing run. See logs for details.`);
    }
}

export async function executeTransaction(operations: (() => Promise<void>)[]): Promise<void> {
    await initDatabase();
    const db = getDatabase();
    try {
        await db.withTransactionAsync(async () => {
            for (const op of operations) {
                await op();
            }
        });
    } catch (error) {
        console.error(`[DB ERROR] Transaction failed`, error);
        throw new Error(`Database transaction failed. See logs for details.`);
    }
}
