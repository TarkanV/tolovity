import { defineStore } from 'pinia';
import { PhysicalPosition, primaryMonitor, Window } from '@tauri-apps/api/window';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'; 
import { listen } from '@tauri-apps/api/event';
import { useTaskStore } from './taskStore';
import { formatMMSS } from '../utils/timeUtils';

export interface CoachButton {
  label: string;
  action: string;
  color: string;
}

export const useCoachStore = defineStore('coach', () => {
  
  /**
   * Centers the overlay window at the bottom of the current monitor.
   */
  async function positionOverlay(win: Window) {
    const monitor = await primaryMonitor();
    if (monitor) {
      const winSize = await win.innerSize();
      const x = Number(((monitor.size.width / 2) - (winSize.width / 2)).toFixed(0));
      const y = Number((monitor.size.height - winSize.height - 100).toFixed(0).toString());
      await win.setPosition(new PhysicalPosition(x, y));
    }
  }

  /**
   * Summons the Coach Overlay with specific content.
   * @param emote - The ID of the expression to show (e.g., 'angry', 'neutral')
   */
  async function summon(message: string, buttons: CoachButton[] = [], emote: string = 'neutral', timeString: string | null = null) {
    const overlayWin = await WebviewWindow.getByLabel('coach'); // We keep the window label 'coach' in config for now

    if (overlayWin) {
      await positionOverlay(overlayWin);
      
      // We send the emote along with the message and buttons
      await overlayWin.emit('coach-open', { message, buttons, emote, timeString });

      await overlayWin.show();
      await overlayWin.setFocus();
    }
  }

  async function banish() {
    const overlayWin = await WebviewWindow.getByLabel('coach');
    if (overlayWin) await overlayWin.hide();
  }

    async function syncTimer(seconds: number) {
      const timeString = formatMMSS(seconds);
      await updateTimer(timeString);
  }

  async function updateTimer(timeString: string) {
       
        const coachWin = await WebviewWindow.getByLabel('coach');
        if (coachWin) {
            await coachWin.emit('coach-tick', { timeString });
        }
    }

  // Global listener for responses from the overlay
  listen('coach-response', (event: any) => {
        const taskStore = useTaskStore();
        const { action } = event.payload;

        if (!taskStore.focusedPomodoroId) return;

        if (action === 'start-break') {
            taskStore.forceStartBreak(taskStore.focusedPomodoroId);
            // MORPH the bubble into the Break Timer interface


            // 2. IMMEDIATE SYNC: Get the newly set session time and push to UI immediately
            const inst = taskStore.instances[taskStore.focusedPomodoroId];
            const initialTime = inst?.sessionRemaining !== undefined ? formatMMSS(inst.sessionRemaining) : null;

            
            summon("Taking a Break...", [
                { label: "Skip Break", action: "skip-break", color: "#f2cb6c" },
                { label: "Stop Task", action: "stop-task", color: "#f26c6c" },
                
            ], 
            'jekky-coach', initialTime,
        );
        } 
        else if (action === 'skip-break') {
            taskStore.startWorkSession(taskStore.focusedPomodoroId);
            banish();
        } 
        else if (action === 'stop-task') {
            taskStore.stopPomodoro(taskStore.focusedPomodoroId); // FIXED: Resets the task completely
            banish();
        }
    });

  return { summon, banish, updateTimer, syncTimer };
});