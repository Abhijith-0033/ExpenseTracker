import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    initDatabase,
    getAccounts,
    getCategories,
    Account,
    CategoryNode
} from '../services/database';
import { useQueryClient } from '@tanstack/react-query';

interface AppContextType {
    accounts: Account[];
    categories: CategoryNode[];
    loading: boolean;
    initError: string | null;
    soundEnabled: boolean;
    dataVersion: number;
    refreshData: () => Promise<void>;
    retryInit: () => Promise<void>;
    setSoundEnabled: (enabled: boolean) => Promise<void>;
}

const AppContext = createContext<AppContextType>({
    accounts: [],
    categories: [],
    loading: true,
    initError: null,
    soundEnabled: true,
    dataVersion: 0,
    refreshData: async () => { },
    retryInit: async () => { },
    setSoundEnabled: async () => { },
});

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [categories, setCategories] = useState<CategoryNode[]>([]);
    const [loading, setLoading] = useState(true);
    const [initError, setInitError] = useState<string | null>(null);
    const [soundEnabled, setSoundEnabledState] = useState(true);
    const [dataVersion, setDataVersion] = useState(0);

    const queryClient = useQueryClient();

    const refreshData = async () => {
        try {
            const [accs, cats] = await Promise.all([
                getAccounts(),
                getCategories()
            ]);
            setAccounts(accs);
            setCategories(cats);
            queryClient.invalidateQueries();
            setDataVersion(v => v + 1);
            import('../widgets/widgetTaskHandler')
                .then(({ syncAndRefreshHomeWidgets }) => syncAndRefreshHomeWidgets())
                .catch(() => {});
            import('../services/sync/SyncEngine')
                .then(({ scheduleDebouncedSync }) => scheduleDebouncedSync(3000))
                .catch(() => {});
        } catch (error) {
            console.error("Failed to fetch data", error);
        }
    };

    const setSoundEnabled = async (enabled: boolean) => {
        try {
            setSoundEnabledState(enabled);
            await AsyncStorage.setItem('sound_enabled', enabled ? 'true' : 'false');
        } catch (error) {
            console.error("Failed to save sound setting", error);
        }
    };

    const runInit = React.useCallback(async () => {
        setLoading(true);
        setInitError(null);
        try {
            await initDatabase();

            // Load sound setting
            try {
                const savedSound = await AsyncStorage.getItem('sound_enabled');
                if (savedSound !== null) {
                    setSoundEnabledState(savedSound === 'true');
                }
            } catch (e) {
                console.error("Error loading sound preference", e);
            }

            await refreshData();
        } catch (error: any) {
            const msg = error?.message || String(error);
            console.error("AppContext initialization error:", error);
            setInitError(msg);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        runInit().catch((err) => console.error("Unhandled init error:", err));
    }, [runInit]);

    return (
        <AppContext.Provider value={{
            accounts,
            categories,
            loading,
            initError,
            soundEnabled,
            dataVersion,
            refreshData,
            retryInit: runInit,
            setSoundEnabled
        }}>
            {children}
        </AppContext.Provider>
    );
};

export const useApp = () => useContext(AppContext);
