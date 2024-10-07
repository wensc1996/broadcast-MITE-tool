export const useWebSocket = (WS_ADDRESS: string) => {
    const ws = new WebSocket(WS_ADDRESS);

    const init = () => {
        ws.addEventListener('open', handleOpen, false);
        ws.addEventListener('close', handleClose, false)
        ws.addEventListener('error', handleError, false)
        ws.addEventListener('message', (message) => {
            console.log('WebSocket message:', message);
        }, false)
    }

    function handleOpen(e:any) {
        console.log('WebSocket open', e);
    }
    function handleClose(e:any) {
        console.log('WebSocket close', e);
    }
    function handleError(e:any) {
        console.log('WebSocket error', e);
    }
    init();
    return ws;
} 