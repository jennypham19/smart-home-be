const { broadcast } = require("../config/websocket");

const emitCancellationTicketUpdated = async(cancellationTicket) => {
    try {
        const dataCancellationTickets = { type: 'CANCELLATION_TICKETS_UPDATED', cancellationTicketId: cancellationTicket?.id || null, timestamp: new Date().toISOString() };
        broadcast('cancellation_tickets:updated', dataCancellationTickets);
    } catch (error) {
        // Không để lỗi broadcast làm hỏng luồng chính (đơn đã được tạo thành công) 
        console.error('Lỗi khi broadcast cancellation_tickets:updated: ' + error.message);
    }
}

module.exports = {
    emitCancellationTicketUpdated
}