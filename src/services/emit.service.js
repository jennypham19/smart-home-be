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

const emitListOrderForProductionEmployeeByStatus = async(id) => {
    try {
        const list = { type: 'LIST_ORDER_BY_STATUS_UPDATED', assignedId: id || null, timestamp: new Date().toISOString() };
        broadcast('list_order_by_status:updated', list);
    } catch (error) {
        // Không để lỗi broadcast làm hỏng luồng chính (đơn đã được tạo thành công) 
        console.error('Lỗi khi broadcast cancellation_tickets:updated: ' + error.message);
    }
}
module.exports = {
    emitCancellationTicketUpdated,
    emitListOrderForProductionEmployeeByStatus
}