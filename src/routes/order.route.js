const express = require('express');
const router = express.Router();
const validate = require('../middlewares/validate');
const orderController = require('../controllers/order.controller');
const orderValidation = require('../validations/order.validation');
const baseValidation = require('../validations/base.validation');

// Lấy toàn bộ đơn hàng sản xuất theo trạng thái pending_approval (không phân trang)
router.get(
    '/list-production-orders-with-status',
    orderController.handleGetAllOrders
)

// API sinh mã đơn hàng
router.get(
    '/generate-order-code',
    orderController.handleGenerateOrderCode
);

// tạo đơn hàng sản xuất
router.post(
    '/order-with-products-created',
    validate(orderValidation.createOrder),
    orderController.handleCreateOrderWithProduct
)

// tạo đơn hàng giao nhận
router.post(
    '/order-shipping-created',
    validate(orderValidation.createOrderShipping),
    orderController.handleCreateOrderShipping
)

// chỉnh sửa đơn hàng 
router.put(
    '/order-with-products-updated/:id',
    validate(orderValidation.updateOrder),
    orderController.handleUpdateOrderWithProduct
)

// Lấy danh sách đơn hàng sản xuất
router.get(
    '/list-orders-with-products/:id',
    validate(baseValidation.queryOptionsWithId),
    orderController.handleGetListOrders
)

// Lấy danh sách đơn hàng chờ tiếp nhận
router.get(
    '/list-received-orders',
    validate(baseValidation.queryOptions),
    orderController.handleGetListReceivedOrders
)

// Lấy danh sách đơn hàng giao nhận chờ tiếp nhận
router.get(
    '/list-received-exchange-orders',
    validate(baseValidation.queryOptions),
    orderController.handleGetListReceivedExchangeOrders
)

// Lấy danh sách đơn hàng cho nhân viên sản xuất: nhóm theo 3 trạng thái + tổng số lượng từng trạng thái
router.get(
    '/list-orders-for-production-employee/:id',
    validate(baseValidation.queryOption),
    orderController.handleListOrdersForProductionEmployee
)

// Lấy danh sách đơn hàng cho nhân viên sản xuất theo 1 trạng thái (table) - phân trang + tìm kiếm
router.get(
    '/orders-for-production-employee-by-status/:id',
    validate(orderValidation.queryOrdersForProductionEmployeeByStatus),
    orderController.handleGetOrdersForProductionEmployeeByStatus
)

// Lấy toàn bộ đơn hàng theo trạng thái pending_manager_approval cho role quản lý (không phân trang)
router.get(
    '/orders-with-status-pending-manager-approval',
    orderController.handleGetAllOrdersWithStatusPendingManagerApproval
)

// Lấy toàn bộ đơn hàng theo trạng thái pending_manager_approval cho role quản lý (Có phân trang)
router.get(
    '/orders-paginated-with-status-pending-manager-approval',
    validate(baseValidation.queryOptions),
    orderController.handleGetAllOrdersPaginatedWithStatusPendingManagerApproval
)

router.get(
    '/detail-orders-with-products/:id',
    validate(baseValidation.queryOption),
    orderController.handleGetDetailOrderWithProducts
)

// Tick/untick 1 sản phẩm trong đơn (trừ/hoàn kho + cập nhật process/status + realtime)
router.patch(
    '/products/:productId/checked',
    validate(orderValidation.updateProductChecked),
    orderController.handleUpdateProductChecked
)

// cập nhật trạng thái đơn hàng hoàn thành
router.patch(
    '/order-completed/:id',
    validate(orderValidation.updateStatusForCompletedOrder),
    orderController.handleUpdateStatusForCompletedOrder
)

// gửi duyệt cho đơn hoàn thành
router.patch(
    '/order-sent-approval/:id',
    validate(orderValidation.updateStatusForCompletedOrder),
    orderController.handleSendApprovalForCompletedOrder
)

// duyệt đơn bởi nhân viên tạo đơn
router.patch(
    '/order-approved-by-app-employee/:id',
    validate(orderValidation.updateStatusForCompletedOrder),
    orderController.handleApprovedByAppEmployee
)

// gửi đơn lên chờ quản lý duyệt
router.patch(
    '/order-sent-approval-to-manager/:id',
    validate(orderValidation.updateStatusForCompletedOrder),
    orderController.handleSendApprovalOrderToManager
)

// duyệt đơn bởi quản lý
router.patch(
    '/order-approved-by-manager/:id',
    validate(orderValidation.updateStatusForPendingApprovalOrder),
    orderController.handleApprovedByManager
)

// từ chối đơn bởi quản lý
router.patch(
    '/order-rejected-by-manager/:id',
    validate(orderValidation.rejectedOrderByManager),
    orderController.handleRejectedByManager
)

// tiếp nhận đơn hàng 
router.patch(
    '/order-received-by-pro-employee/:orderId',
    validate(orderValidation.receivedOrderByEmployee),
    orderController.handleReceivedOrderByProEmployee
)

// tiếp nhận đơn hàng bởi nhân viên giao
router.patch(
    '/order-received-by-exchange-employee/:orderId',
    validate(orderValidation.receivedOrderByEmployee),
    orderController.handleReceivedOrderByExchangeEmployee
)

// Xóa đơn hàng ở trạng thái chờ phê duyệt
router.delete(
    '/order-with-status-pending-manager-approval-deleted/:id',
    validate(baseValidation.queryOption),
    orderController.handleDeleteOrder
)

// Lấy danh sách đơn hàng giao nhận có trạng thái pending_approval (Chờ phê duyệt)
router.get(
    '/exchange-orders-with-pending-approval',
    validate(baseValidation.queryOptions),
    orderController.handleGetListExchangeOrderWithPendingApproval
)

// Lấy danh sách đơn hàng giao nhận
router.get(
    '/exchange-orders/:id',
    validate(baseValidation.queryOptionsWithId),
    orderController.handleGetListExchangeOrders
)

// Lấy danh sách đơn hàng sản xuất theo trạng thái đã duyệt, chờ sản xuất, đang sản xuất, đã sản xuất, bị từ chối
router.get(
    '/list-orders-with-status',
    validate(orderValidation.queryOrder),
    orderController.handleGetListOrdersWithStatus
)

// Lấy danh sách đơn hàng giao nhận theo trạng thái đã duyệt, chờ lấy hàng, đã lấy hàng, đang giao, đã giao, giao thành công, bị từ chối
router.get(
    '/list-exchange-orders-with-status',
    validate(orderValidation.queryOrder),
    orderController.handleGetListExchangeOrdersWithStatus
)

// duyệt đơn giao nhận bởi quản lý
router.patch(
    '/exchange-order-approved-by-manager/:id',
    validate(orderValidation.updateStatusForPendingApprovalOrder),
    orderController.handleApprovedExchangeOrderByManager
)

// Lấy danh sách đơn hàng giao nhận chờ lấy hàng
router.get(
    '/exchange-orders-with-awaiting-pickup',
    validate(baseValidation.queryOptions),
    orderController.handleGetListExchangeOrdersWithAwaitingPickup
)

// cập nhật trạng thái giao hàng theo từng bước (tick vòng tròn / nút Thành công - Thất bại)
router.patch(
    '/delivery-orders/:id/status',
    validate(orderValidation.updateDeliveryStatusByStep),
    orderController.handleUpdateDeliveryStatusByStep
)

// Lấy danh sách đơn hàng sản xuất theo ngày hiện tại để phục vụ dashboard (không phân trang)
router.get(
    '/list-orders-for-dashboard',
    validate(orderValidation.queryOrderForDashboard),
    orderController.handleGetListOrdersForDashboard
)

// Lấy tổng số lượng đơn sản xuất + đơn giao nhận đã duyệt/bị từ chối theo tháng hiện tại để phục vụ dashboard 
router.get(
    '/total-orders-and-exchange-orders-for-dashboard',
    validate(orderValidation.queryOrderForDashboard),
    orderController.handleGetTotalOrdersAndExchangeOrdersForDashboard
)

// Lưu trữ đơn hàng
router.patch(
    '/order-archived/:id',
    validate(orderValidation.archivedOrder),
    orderController.handleArchivedOrder
)

// Hủy đơn hàng
router.patch(
    '/production-order-cancelled-or-send-approval/:id',
    validate(orderValidation.cancelledOrder),
    orderController.handleCancelledOrder
)

// Lấy danh sách phiếu yêu cầu huỷ đơn (phân trang) theo trạng thái pending_approval & approved
router.get(
    '/list-cancellation-tickets',
    validate(orderValidation.queryCancellationTicketsOptions),
    orderController.handleGetListCancellationTickets
)

// Duyệt hủy đơn hàng bởi quản lý khi đơn hàng ở trạng thái đã duyệt
router.patch(
    '/cancellation-ticket-approved-by-manager/:id',
    validate(orderValidation.approvedCancellationTicket),
    orderController.handleApprovedCancellationTicketsByManager
)

// Lấy danh sách đơn lưu trữ ở role nhân viên tạo đơn
router.get(
    '/list-archive-orders',
    validate(baseValidation.queryOptions),
    orderController.handleGetArchiveOrderInRoleSaleEmployee
)
module.exports = router