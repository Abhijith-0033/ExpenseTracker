import { Audio } from 'expo-av';

let expenseSound: Audio.Sound | null = null;
let incomeSound: Audio.Sound | null = null;
let isInitialized = false;
let initPromise: Promise<void> | null = null;
let expenseLoadPromise: Promise<Audio.Sound> | null = null;
let incomeLoadPromise: Promise<Audio.Sound> | null = null;

/**
 * Initializes the audio mode for the application.
 * Respects system silent mode and ducks other audio.
 */
export const initSoundService = async () => {
    if (isInitialized) return;
    if (initPromise) return initPromise;

    initPromise = (async () => {
        try {
            await Audio.setAudioModeAsync({
                playsInSilentModeIOS: false,
                shouldDuckAndroid: true,
                playThroughEarpieceAndroid: false,
                staysActiveInBackground: false,
            });
            isInitialized = true;
        } catch (error) {
            console.warn("SoundService: Failed to set audio mode", error);
        } finally {
            initPromise = null;
        }
    })();

    return initPromise;
};

/**
 * Plays the expense creation sound.
 * @param enabled Whether sound is enabled in settings.
 */
export const playExpenseSound = async (enabled: boolean = true) => {
    if (!enabled) return;
    await initSoundService();
    try {
        if (expenseSound) {
            await expenseSound.replayAsync();
            return;
        }
        if (expenseLoadPromise) {
            const sound = await expenseLoadPromise;
            await sound.replayAsync();
            return;
        }
        expenseLoadPromise = Audio.Sound.createAsync(
            require('../assets/sounds/expense.wav'),
            { shouldPlay: true }
        ).then(({ sound }) => {
            expenseSound = sound;
            return sound;
        }).finally(() => {
            expenseLoadPromise = null;
        });
        await expenseLoadPromise;
    } catch (error) {
        console.warn("SoundService: Failed to play expense sound", error);
    }
};

/**
 * Plays the income creation sound.
 * @param enabled Whether sound is enabled in settings.
 */
export const playIncomeSound = async (enabled: boolean = true) => {
    if (!enabled) return;
    await initSoundService();
    try {
        if (incomeSound) {
            await incomeSound.replayAsync();
            return;
        }
        if (incomeLoadPromise) {
            const sound = await incomeLoadPromise;
            await sound.replayAsync();
            return;
        }
        incomeLoadPromise = Audio.Sound.createAsync(
            require('../assets/sounds/income.wav'),
            { shouldPlay: true }
        ).then(({ sound }) => {
            incomeSound = sound;
            return sound;
        }).finally(() => {
            incomeLoadPromise = null;
        });
        await incomeLoadPromise;
    } catch (error) {
        console.warn("SoundService: Failed to play income sound", error);
    }
};

/**
 * Unloads sounds from memory.
 */
export const unloadSounds = async () => {
    try {
        if (expenseLoadPromise) {
            await expenseLoadPromise.catch(() => {});
        }
        if (incomeLoadPromise) {
            await incomeLoadPromise.catch(() => {});
        }
        if (expenseSound) {
            await expenseSound.unloadAsync();
            expenseSound = null;
        }
        if (incomeSound) {
            await incomeSound.unloadAsync();
            incomeSound = null;
        }
        isInitialized = false;
        initPromise = null;
    } catch (error) {
        console.warn("SoundService: Failed to unload sounds", error);
    }
};
