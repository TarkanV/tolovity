//uStore.ts

import { defineStore, acceptHMRUpdate } from "pinia";

import { ref } from "vue";


export interface DialogButton {
    label: string;
    value: any;
    className: 'btn-primary' | 'btn-secondary' | 'btn-tertiary' | 'btn-danger'; // e.g., 'btn-danger', 'btn-primary', 'btn-secondary'
    isDefault?: boolean; // NEW: Triggers on Enter
    isCancel?: boolean; 
}

export const useUiStore = defineStore('uiStore', () => {
    const isOpen = ref(false);
    const title = ref('');
    const message = ref('');
    const buttons = ref<DialogButton[]>([]);
    const confirmText = ref('Confirm');
    const cancelText = ref('Cancel');
    const isDanger = ref(false);

    let resolvePromise: (value: boolean) => void;


    function showDialog(options: { 
        title: string; 
        message: string; 
        isDanger?: boolean;
        buttons: DialogButton[] 
    }) {
        title.value = options.title;
        message.value = options.message;
        isDanger.value = options.isDanger || false;
        buttons.value = options.buttons;
        isOpen.value = true;
        return new Promise<any>((res) => { resolvePromise = res; });
    }

    function confirm(options: { title: string; message: string; confirmText?: string; cancelText?: string; isDanger?: boolean }) {
        title.value = options.title;
        message.value = options.message;
        confirmText.value = options.confirmText || 'Confirm';
        cancelText.value = options.cancelText || 'Cancel';
        isDanger.value = options.isDanger || false;

        // Map the legacy properties into the new button array
        buttons.value = [
            { label: cancelText.value, value: false, className: 'btn-secondary', isCancel: true },
            { 
                label: confirmText.value, 
                value: true, 
                className: isDanger.value ? 'btn-danger' : 'btn-primary',
                isDefault: true // Set as the Enter key target
            }
        ];

        isOpen.value = true;
        return new Promise<boolean>((res) => { resolvePromise = res; });
    }

    function handleAction(result: boolean) {
        isOpen.value = false;
        if (resolvePromise) resolvePromise(result);
    }

    return { isOpen, title, message, confirmText, cancelText, showDialog, buttons, isDanger, confirm, handleAction };


}) 


