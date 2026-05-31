//settingsStore.ts 

import { defineStore, acceptHMRUpdate } from 'pinia';
import { ref } from 'vue';
import { TimerType } from './taskStore';
import { availableSounds } from '../utils/audioManager'; //

// --- SCHEMA DEFINITIONS ---
// This defines the "UI Builder" rules for our settings.
export type SettingType = 'boolean' | 'number' | 'select' | 'time' | 'text' | 'password' | 'duration';

export interface SettingDefinition {
  id: keyof SettingsConfig; // Must match exactly with a key in SettingsConfig
  label: string;
  description?: string;
  type: SettingType;
  group: string; // Used to organize the UI into sections
  min?: number;
  max?: number;
  unit?: 'seconds' | 'minutes' | 'days';
  options?: { label: string; value: any }[];
}

// --- STATE INTERFACE ---
// This defines the actual data that gets saved and used across the app
export interface SettingsConfig {
  // General & Time
  dayResetHour: number; 
  overdueThresholdDays: number;  
  defaultRecurrenceType : 'none' | 'daily' | 'weekly' | 'every_x_days' | 'ghost'; 
  
  // Pomodoro Defaults
  defaultTimerType: 'stopwatch' | 'pomodoro' | 'tabata';
  defaultWorkMinutes: number;  
  defaultBreakMinutes: number;  
  autoStartBreaks: boolean;
  autoStartWork: boolean;
  countBreakTimeInTask: boolean;
  breakSnoozeMinutes: number;
  breakSnoozeLimit: number;
  breakOverstayThresholdMinutes: number; 
  preBreakWarningSeconds: number;
  longBreakLimitMinutes: number;

  // Tracker & Slack
  slackMonitorStartTime: string;
  slackMonitorEndTime: string;   
  slackToleranceMinutes: number; 
  gracePeriodMinutes: number;    
  slackHarassIntervalMinutes: number;

  // Offline & Time-Leaps (NEW)
  offlineAlibiEnabled: boolean;
  offlineAutoApplyToTask: boolean;

  // Accountability & AI
  enableSurvey: boolean;
  aiApiKey: string;

  // Audio
  soundBreakStartPrompt: string;
  soundBreakStart: string;
  soundBreakEndPrompt: string;
  soundBreakEnd: string;
  soundTaskComplete: string;
  soundPreBreakTick: string; 
}


// --- THE SCHEMA (The UI Blueprint) ---
// To add a new setting later, just add an object here and a key in SettingsConfig!
export const SETTINGS_SCHEMA: SettingDefinition[] = [
  // --- Group: Time & Scheduling ---
  { 
    id: 'dayResetHour', 
    label: 'Day Reset Hour (24h)', 
    description: 'At what hour does "Today" become "Yesterday"?', 
    type: 'number', 
    group: 'Time & Scheduling', 
    min: 0, 
    max: 23 
  },
  { 
    id: 'overdueThresholdDays', 
    label: 'Overdue Threshold', 
    type: 'duration', 
    unit: 'days', 
    group: 'Time & Scheduling', 
    min: 1 
  },
  { 
    id: 'defaultRecurrenceType', 
    label: 'Default Recurrence Type', 
    type: 'select', 
    group: 'Time & Scheduling', 
    options: [
      { label: 'One Time (On Specific Date)', value: 'none' },
      { label: 'Daily', value: 'daily' },
      { label: 'Weekly', value: 'weekly' },
      { label: 'Every X Days', value: 'every_x_days' },
    ]
  },

  // --- Group: Pomodoro Rules ---
  { 
    id: 'defaultTimerType', 
    label: 'Default Timer Type', 
    type: 'select', 
    group: 'Pomodoro Rules', 
    options: [
      { label: 'Pomodoro', value: 'pomodoro' },
      { label: 'Stopwatch', value: 'stopwatch' },
      { label: 'Tabata', value: 'tabata' }
    ] 
  },
  { id: 'defaultWorkMinutes', label: 'Default Work Session', type: 'duration', unit: 'minutes', group: 'Pomodoro Rules', min: 1 },
  { id: 'defaultBreakMinutes', label: 'Default Break Duration', type: 'duration', unit: 'minutes', group: 'Pomodoro Rules', min: 5 },
  { id: 'longBreakLimitMinutes', label: 'Long Break Daily Allowance', type: 'duration', unit: 'minutes', group: 'Pomodoro Rules', min: 1 },
  { 
    id: 'breakOverstayThresholdMinutes', 
    label: 'Break Overstay Buffer', 
    description: 'Minutes you can ignore the "Break Finished" prompt before it becomes a hostage Alibi.', 
    type: 'duration', 
    unit: 'minutes', 
    group: 'Pomodoro Rules', 
    min: 0.1 
  },
  { 
    id: 'preBreakWarningSeconds', 
    label: 'Pre-Break Warning (HUD)', 
    description: '0 to disable. Time before break prompt appears.', 
    type: 'duration', 
    unit: 'seconds', 
    group: 'Pomodoro Rules', 
    min: 0 
  },
  { id: 'breakSnoozeMinutes', label: 'Snooze Duration', type: 'duration', unit: 'minutes', group: 'Pomodoro Rules', min: 0.1 },
  { id: 'breakSnoozeLimit', label: 'Max Snoozes Allowed', description: '0 = Unlimited', type: 'number', group: 'Pomodoro Rules', min: 0 },
  { id: 'autoStartBreaks', label: 'Auto-Start Breaks', description: 'Skip the prompt when a work session ends.', type: 'boolean', group: 'Pomodoro Rules' },
  { id: 'autoStartWork', label: 'Auto-Start Work', description: 'Skip the prompt when a break ends.', type: 'boolean', group: 'Pomodoro Rules' },
  { id: 'countBreakTimeInTask', label: 'Count Breaks in Task Time', description: 'If enabled, break durations add to your total time spent on the task.', type: 'boolean', group: 'Pomodoro Rules' },

  // --- Group: Tracker & Slack ---
  { id: 'slackMonitorStartTime', label: 'Monitor Start Time', description: 'When should Coach start watching you?', type: 'time', group: 'Tracker & Slack' },
  { id: 'slackMonitorEndTime', label: 'Monitor End Time', description: 'When does your workday end?', type: 'time', group: 'Tracker & Slack' },
  { 
    id: 'slackToleranceMinutes', 
    label: 'Slack Tolerance (Min)', 
    description: 'How long can you be idle before being harassed?', 
    type: 'duration', 
    unit: 'minutes', 
    group: 'Tracker & Slack', 
    min: 0 
  },
  { id: 'gracePeriodMinutes', label: 'Between-Task Grace Period', type: 'duration', unit: 'minutes', group: 'Tracker & Slack', min: 0 },
  { 
    id: 'slackHarassIntervalMinutes', 
    label: 'Slack Reminder Interval', 
    description: 'How often Coach nags you if you keep slacking.', 
    type: 'duration', 
    unit: 'minutes', 
    group: 'Tracker & Slack', 
    min: 0.1 
  },

  // --- Group: Offline & Time-Leaps ---
  { 
    id: 'offlineAlibiEnabled', 
    label: 'Prompt Alibi for Offline Time', 
    description: 'When app wakes up, ask where the time went.', 
    type: 'boolean', 
    group: 'Offline & Time-Leaps' 
  },
  { 
    id: 'offlineAutoApplyToTask', 
    label: 'Auto-Apply Offline Time to Task', 
    description: 'If a task was running when closed, automatically apply the time leap to it.', 
    type: 'boolean', 
    group: 'Offline & Time-Leaps' 
  },

  // --- Group: Accountability & AI ---
  { id: 'enableSurvey', label: 'Enable Daily Survey', description: 'Prompt a review of your completed/failed tasks at the end of the day.', type: 'boolean', group: 'Accountability & AI' },
  { id: 'aiApiKey', label: 'AI API Key (Placeholder)', description: 'For dynamic Coach roasts.', type: 'password', group: 'Accountability & AI' },

  // --- Group: Audio ---
  { id: 'soundBreakStartPrompt', label: 'Sound: Work Finished (Prompt)', type: 'select', group: 'Audio', options: availableSounds },
  { id: 'soundBreakStart', label: 'Sound: Break Started', type: 'select', group: 'Audio', options: availableSounds },
  { id: 'soundBreakEndPrompt', label: 'Sound: Break Finished (Prompt)', type: 'select', group: 'Audio', options: availableSounds },
  { id: 'soundBreakEnd', label: 'Sound: Work Started', type: 'select', group: 'Audio', options: availableSounds },
  { id: 'soundTaskComplete', label: 'Sound: Task Completed', type: 'select', group: 'Audio', options: availableSounds },
  { id: 'soundPreBreakTick', label: 'Sound: Warning Tick', type: 'select', group: 'Audio', options: availableSounds }, 
];

export const useSettingsStore = defineStore('settings', () => {
  // --- STATE ---
  
  // The master toggle for the Slack Monitor (Used in the Top Bar)
  const isSlackMonitorActive = ref(false);

  // The actual configuration data. These are the default values on first load.
  const config = ref<SettingsConfig>({
    dayResetHour: 4,
    overdueThresholdDays: 1,
    gracePeriodMinutes: 5,
    slackHarassIntervalMinutes: 5,
    breakSnoozeMinutes: 5,
    breakSnoozeLimit: 3,
    longBreakLimitMinutes: 15,
    breakOverstayThresholdMinutes: 2,      
    preBreakWarningSeconds: 5, 
    defaultTimerType: 'pomodoro',
    defaultWorkMinutes: 25,
    defaultBreakMinutes: 5,
    
    defaultRecurrenceType: 'none',
    slackMonitorStartTime: "09:00",
    slackMonitorEndTime: "17:00",
    slackToleranceMinutes: 1,
    countBreakTimeInTask: false,
    enableSurvey: true,
    aiApiKey: "",
    autoStartBreaks: false,
    autoStartWork: false,
    soundBreakStartPrompt: '',
    soundBreakStart: '',
    soundBreakEndPrompt: '',
    soundBreakEnd: '',
    soundTaskComplete: '',
    soundPreBreakTick: '',
    offlineAlibiEnabled: true,      // NEW
    offlineAutoApplyToTask: false,  // NEW
  });

  // --- ACTIONS ---
  function toggleSlackMonitor() {
    isSlackMonitorActive.value = !isSlackMonitorActive.value;
  }

  // --- GETTERS (Helpers for other components) ---
  // If taskStore asks for default work seconds, we convert the minutes here
  function getDefaultWorkSeconds() { return config.value.defaultWorkMinutes * 60; }
  function getDefaultBreakSeconds() { return config.value.defaultBreakMinutes * 60; }

  return {
    isSlackMonitorActive,
    config,
    toggleSlackMonitor,
    getDefaultWorkSeconds,
    getDefaultBreakSeconds
  };
}, {
  persist: true // Saves EVERYTHING (isSlackMonitorActive and config) to local storage
});



