//coachStore.ts 

import { defineStore, acceptHMRUpdate } from 'pinia';
import { PhysicalPosition, PhysicalSize, primaryMonitor, Window } from '@tauri-apps/api/window';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'; 
import { listen } from '@tauri-apps/api/event';
import { useTaskStore } from './taskStore';



const WINDOW_MODES = {
    'coach': { width: 1100, height: 400, align: 'bottom-center' },
    'alibi': { width: 800, height: 600, align: 'center' }, // Increased height for dropdown
    'hud':   { width: 150, height: 80, align: 'top-center' }  // Smallest possible for just the timer
};

export type OverlayMode = keyof typeof WINDOW_MODES;


export const useCoachStore = defineStore('coach', () => {
  


  async function configureWindow(win: Window, mode: OverlayMode) {
    const monitor = await primaryMonitor();
    if (!monitor) return;

    const config = WINDOW_MODES[mode];
    
    // 1. Resize the window dynamically
    await win.setSize(new PhysicalSize(config.width, config.height));

    // 2. Position it based on the mode's alignment rules
    let x = 0, y = 0;
    if (config.align === 'bottom-center') {
        x = (monitor.size.width / 2) - (config.width / 2);
        y = monitor.size.height - config.height - 50; // Slightly above bottom
    } else if (config.align === 'center') {
        x = (monitor.size.width / 2) - (config.width / 2);
        y = (monitor.size.height / 2) - (config.height / 2);
    }else if (config.align === 'top-center') {
        x = (monitor.size.width / 2) - (config.width / 2);
        y = 20; // Slightly below the absolute top
    } 
    else if (config.align === 'top-right') {
        x = monitor.size.width - config.width - 50;
        y = 50;
    }
    
    await win.setPosition(new PhysicalPosition(Math.round(x), Math.round(y)));
  }

  /*
  async function positionOverlay(win: Window) {
    const monitor = await primaryMonitor();
    if (monitor) {
      const winSize = await win.innerSize();
      const x = Number(((monitor.size.width / 2) - (winSize.width / 2)).toFixed(0));
      const y = Number((monitor.size.height - winSize.height - 100).toFixed(0).toString());
      await win.setPosition(new PhysicalPosition(x, y));
    }
  }
  */

  /*
  // Brings the window to the front and syncs the state
  async function summon(promptState: any) {
    const overlayWin = await WebviewWindow.getByLabel('coach');
    if (overlayWin) {
      await positionOverlay(overlayWin);
      await overlayWin.emit('coach-sync-state', promptState);
      await overlayWin.show();
      await overlayWin.setFocus();
    }
  }
    */

  async function summon(promptState: any, mode: OverlayMode = 'coach') {
    const overlayWin = await WebviewWindow.getByLabel('coach');
    if (overlayWin) {
      await configureWindow(overlayWin, mode);
      // We pass the mode to the Vue component so it knows which UI to render
      await overlayWin.emit('coach-sync-state', { ...promptState, mode });
      
       await overlayWin.setAlwaysOnTop(true);
      await overlayWin.show();


      
      
      //await overlayWin.setFocus();
    }
  }


  // Updates the window content without hiding/showing it (no flicker)
  async function syncState(promptState: any) {
    const overlayWin = await WebviewWindow.getByLabel('coach');
    if (overlayWin) {
        // --- WHAT CHANGED: Map prompt type to window mode dynamically ---
        const modeMap: Record<string, OverlayMode> = {
            'prompt': 'coach', 'break': 'coach', 'alibi': 'alibi', 'hud': 'hud'
        };
        const mode = modeMap[promptState.type] || 'coach';
        
        await configureWindow(overlayWin, mode);
        await overlayWin.emit('coach-sync-state', { ...promptState, mode });
    }
}

  // Hides the window
  async function banish() {
    const overlayWin = await WebviewWindow.getByLabel('coach');
    if (overlayWin) await overlayWin.hide();
  }

   

  // Listens for clicks from the Coach window and routes them to the Task Store
  listen('coach-response', (event: any) => {
      const taskStore = useTaskStore();
      const { action, payload } = event.payload;

    //  if (taskStore.focusedPomodoroId) {
       
          taskStore.handlePromptAction(taskStore.focusedPomodoroId, action, payload);
     // }
  });

  return { summon, banish, syncState };
});

