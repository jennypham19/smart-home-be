const { StatusCodes } = require('http-status-codes');
const catchAsync = require('../utils/catchAsync');
const pick = require('../utils/pick');
const orderService = require('../services/order.service');

// Lấy mã đơn hàng
const handleGenerateOrderCode = catchAsync(async(req, res) => {
    const orderCode = await orderService.getNewOrderCode();
    res.status(StatusCodes.OK).send({ success: true, message: 'Tạo mã đơn hàng thành công.', data: { order_code: orderCode } })
})

// Tạo đơn hàng + sản phẩm
const handleCreateOrderWithProduct = catchAsync(async(req, res) => {
    await orderService.createOrderWithProduct(req.body);
    res.status(StatusCodes.CREATED).send({ success: true, message: "Tạo đơn hàng sản xuất thành công"})
})

// Chỉnh sửa đơn hàng + sản phẩm
const handleUpdateOrderWithProduct = catchAsync(async(req, res) => {
    await orderService.updateOrderWithProduct(req.params.id, req.body);
    res.status(StatusCodes.OK).send({ success: true, message: "Chỉnh sửa đơn hàng sản xuất thành công"})
})

// Tạo đơn hàng giao nhận
const handleCreateOrderShipping = catchAsync(async(req, res) => {
    await orderService.createOrderShipping(req.body);
    res.status(StatusCodes.CREATED).send({ success: true, message: "Tạo đơn hàng giao nhận thành công"})
})

// Lấy danh sách đơn hàng sản xuất
const handleGetListOrders = catchAsync(async(req, res) => {
    const queryOptions = pick(req.query, ['page', 'limit', 'searchTerm', 'status']);
    const orders = await orderService.getListOrderWithProduct(req.params.id, queryOptions);    
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn hàng thành công", data: orders })
})

// Lấy danh sách đơn hàng chờ tiếp nhận
const handleGetListReceivedOrders = catchAsync(async(req, res) => {
    const queryOptions = pick(req.query, ['page', 'limit', 'searchTerm']);
    const orders = await orderService.getListReceivedOrder(queryOptions);    
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn hàng thành công", data: orders })
})

// Lấy danh sách đơn hàng giao nhận chờ tiếp nhận
const handleGetListReceivedExchangeOrders = catchAsync(async(req, res) => {
    const queryOptions = pick(req.query, ['page', 'limit', 'searchTerm']);
    const orders = await orderService.getListExchangeOrdersReceived(queryOptions);    
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn hàng thành công", data: orders })
})

// Lấy danh sách đơn hàng cho nhân viên sản xuất: nhóm theo 3 trạng thái + tổng số lượng từng trạng thái
const handleListOrdersForProductionEmployee = catchAsync(async(req, res) => {
    const list = await orderService.getListOrdersForProductionEmployee(req.params.id);
    res.status(StatusCodes.OK).send({ success: true, message: 'Lấy danh sách thành công', data: list})
})

// Lấy danh sách đơn hàng cho nhân viên sản xuất theo 1 trạng thái (table) - phân trang + tìm kiếm
const handleGetOrdersForProductionEmployeeByStatus = catchAsync(async(req, res) => {
    const { status, page, limit, searchTerm } = req.query;
    const list = await orderService.getOrdersForProductionEmployeeByStatus(req.params.id, { status, page, limit, searchTerm });
    res.status(StatusCodes.OK).send({ success: true, message: 'Lấy danh sách thành công', data: list})
})

// Lấy danh sách chi tiết đơn hàng
const handleGetDetailOrderWithProducts = catchAsync(async(req, res) => {
    const order = await orderService.getDetailOrderWithProduct(req.params.id);
    res.status(StatusCodes.OK).send({ success: true, message: 'Lấy thông tin chi tiết thành công. ', data: order })
})

// Tick/untick 1 sản phẩm trong đơn
const handleUpdateProductChecked = catchAsync(async(req, res) => {
    const order = await orderService.updateProductChecked(req.params.productId, req.body.isChecked);
    res.status(StatusCodes.OK).send({ success: true, message: 'Cập nhật trạng thái sản phẩm thành công', data: order })
})

// cập nhật trạng thái đơn hàng hoàn thành
const handleUpdateStatusForCompletedOrder = catchAsync(async(req, res) => {
    await orderService.updateStatusForOrderCompleted(req.params.id, req.body.status);
    res.status(StatusCodes.OK).send({ success: true, message: 'Cập nhật đơn hoàn thành thành công.'})
})

// gửi duyệt cho đơn hoàn thành
const handleSendApprovalForCompletedOrder = catchAsync(async(req, res) => {
    await orderService.sendApprovalForOrderCompleted(req.params.id, req.body.status);
    res.status(StatusCodes.OK).send({ success: true, message: 'Gửi duyệt đơn hoàn thành thành công.'})
})

// Lấy toàn bộ đơn hàng theo trạng thái pending_approval (không phân trang)
const handleGetAllOrders = catchAsync(async(req, res) => {
    const orders = await orderService.getAllOrders();
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn hàng thành công.", data: orders })
})

// duyệt đơn bởi nhân viên tạo đơn
const handleApprovedByAppEmployee = catchAsync(async(req, res) => {
    await orderService.approvedByAppEmployee(req.params.id, req.body.status);
    res.status(StatusCodes.OK).send({ success: true, message: "Duyệt đơn hàng thành công." })
})

// gửi đơn lên chờ quản lý duyệt
const handleSendApprovalOrderToManager = catchAsync(async(req, res) => {
    await orderService.sendApprovalOrderToManager(req.params.id, req.body.status);
    res.status(StatusCodes.OK).send({ success: true, message: "Gửi duyệt thành công." })
})

// Lấy toàn bộ đơn hàng theo trạng thái pending_manager_approval cho role quản lý (không phân trang)
const handleGetAllOrdersWithStatusPendingManagerApproval = catchAsync(async(req, res) => {
    const orders = await orderService.getAllOrdersWithStatusPendingManagerApproval();
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn hàng thành công.", data: orders })
}) 

// Lấy toàn bộ đơn hàng theo trạng thái pending_manager_approval cho role quản lý (Có phân trang)
const handleGetAllOrdersPaginatedWithStatusPendingManagerApproval = catchAsync(async(req, res) => {
    const queryOptions = pick(req.query, ['page', 'limit', 'searchTerm']);
    const orders = await orderService.getAllOrdersPaginatedWithStatusPendingManagerApproval(queryOptions);
    res.status(StatusCodes.OK).send({ success: true, message: 'Lấy danh sách đơn hàng thành công.', data: orders})
})

// duyệt đơn bởi quản lý
const handleApprovedByManager= catchAsync(async(req, res) => {
    await orderService.approvedByManager(req.params.id, req.body);
    res.status(StatusCodes.OK).send({ success: true, message: "Duyệt đơn hàng thành công." })
})

// phần tiếp nhận đơn
const handleReceivedOrderByProEmployee = catchAsync(async(req, res) => {
    await orderService.receivedOrderByProEmployee(req.params.orderId, req.body)
    res.status(StatusCodes.OK).send({ success: true, message: "Tiếp nhận đơn hàng thành công." })
})

// tiếp nhận đơn hàng bởi nhân viên giao
const handleReceivedOrderByExchangeEmployee = catchAsync(async(req, res) => {
    await orderService.receivedOrderByExchangeEmployee(req.params.orderId, req.body)
    res.status(StatusCodes.OK).send({ success: true, message: "Tiếp nhận đơn hàng thành công." })
})

// Xóa đơn hàng ở trạng thái chờ quản lý phê duyệt
const handleDeleteOrder = catchAsync(async(req, res) => {
    await orderService.deleteOrder(req.params.id)
    res.status(StatusCodes.OK).send({ success: true, message: "Xóa đơn hàng thành công" })
})

// Lấy danh sách đơn hàng giao nhận có trạng thái pending_approval (Chờ phê duyệt)
const handleGetListExchangeOrderWithPendingApproval= catchAsync(async(req, res) => {
    const queryOptions = pick(req.query, ['page', 'limit', 'searchTerm']);
    const orders = await orderService.getListExchangeOrderWithPendingApproval(queryOptions);    
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn hàng thành công", data: orders })
})

// Lấy danh sách đơn hàng giao nhận
const handleGetListExchangeOrders = catchAsync(async(req, res) => {
    const queryOptions = pick(req.query, ['page', 'limit', 'searchTerm', 'status']);
    const orders = await orderService.getListExchangeOrders(req.params.id, queryOptions);    
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn hàng thành công", data: orders })
})

// Lấy danh sách đơn hàng sản xuất theo trạng thái đã duyệt, chờ sản xuất, đang sản xuất, đã sản xuất, bị từ chối
const handleGetListOrdersWithStatus = catchAsync(async(req, res) => {
    const queryOptions = pick(req.query, ['page', 'limit', 'searchTerm', 'status']);
    const orders = await orderService.getListOrdersWithStatus(queryOptions);
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn hàng thành công", data: orders })
})

// Lấy danh sách đơn hàng giao nhận theo trạng thái đã duyệt, chờ lấy hàng, đã lấy hàng, đang giao, đã giao, giao thành công, bị từ chối
const handleGetListExchangeOrdersWithStatus = catchAsync(async(req, res) => {
    const queryOptions = pick(req.query, ['page', 'limit', 'searchTerm', 'status']);
    const orders = await orderService.getListExchangeOrdersWithStatus(queryOptions);
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn hàng thành công", data: orders })
})

// duyệt đơn giao nhận bởi quản lý
const handleApprovedExchangeOrderByManager= catchAsync(async(req, res) => {
    await orderService.approvedExchangeOrderByManager(req.params.id, req.body);
    res.status(StatusCodes.OK).send({ success: true, message: "Duyệt đơn hàng thành công." })
})

// Lấy danh sách đơn hàng giao nhận chờ lấy hàng
const handleGetListExchangeOrdersWithAwaitingPickup= catchAsync(async(req, res) => {
    const queryOptions = pick(req.query, ['page', 'limit', 'searchTerm']);
    const orders = await orderService.getListExchangeOrdersWithAwaitingPickup(queryOptions);    
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn hàng thành công", data: orders })
})

// cập nhật trạng thái giao hàng theo từng bước (tick vòng tròn / nút Thành công - Thất bại)
const handleUpdateDeliveryStatusByStep = catchAsync(async(req, res) => {
    const deliveryOrder = await orderService.updateDeliveryStatusByStep(req.params.id, req.body.result);
    res.status(StatusCodes.OK).send({ success: true, message: "Cập nhật trạng thái giao hàng thành công", data: deliveryOrder })
})

// Lấy danh sách đơn hàng sản xuất theo ngày hiện tại để phục vụ dashboard (không phân trang)
const handleGetListOrdersForDashboard = catchAsync(async(req, res) => {
    const date = req.query.date; // Ngày hiện tại
    const orders = await orderService.getListOrdersForDashboard(date);
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn hàng thành công", data: orders })
})

// Lấy tổng số lượng đơn sản xuất + đơn giao nhận đã duyệt/bị từ chối theo tháng hiện tại để phục vụ dashboard 
const handleGetTotalOrdersAndExchangeOrdersForDashboard = catchAsync(async(req, res) => {
    const date = req.query.date // Ngày hiện tại
    const total = await orderService.getTotalOrdersAndExchangeOrdersForDashboard(date);
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy tổng số lượng đơn hàng thành công", data: total })
})

// từ chối đơn bởi quản lý
const handleRejectedByManager = catchAsync(async(req, res) => {
    await orderService.rejectedByManager(req.params.id, req.body);
    res.status(StatusCodes.OK).send({ success: true, message: "Từ chối đơn hàng thành công." })
})

// lưu trữ đơn hàng
const handleArchivedOrder = catchAsync(async(req, res) => {
    await orderService.archivedOrder(req.params.id, req.body);
    res.status(StatusCodes.OK).send({ success: true, message: "Lưu trữ đơn hàng thành công."})
})

// Duyệt hủy đơn hàng
const handleCancelledOrder = catchAsync(async(req, res) => {
    await orderService.cancelledOrder(req.params.id, req.body);
    res.status(StatusCodes.OK).send({ success: true })
})

// Lấy danh sách phiếu yêu cầu huỷ đơn (phân trang) theo trạng thái pending_approval & approved
const handleGetListCancellationTickets = catchAsync(async(req, res) => {
    const queryOptions = pick(req.query, ['page', 'limit', 'status']);
    const cancellationTickets = await orderService.getListCancellationTickets(queryOptions);    
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn hàng thành công", data: cancellationTickets })
})

// Duyệt hủy đơn hàng bởi quản lý khi đơn hàng ở trạng thái đã duyệt
const handleApprovedCancellationTicketsByManager = catchAsync(async(req, res) => {
    await orderService.approvedCancellationTicketsByManager(req.params.id, req.body);
    res.status(StatusCodes.OK).send({ success: true, message: "Duyệt hủy đơn thành công."})
})

// Lấy danh sách đơn lưu trữ ở role nhân viên tạo đơn
const handleGetArchiveOrderInRoleSaleEmployee = catchAsync(async(req, res) => {
    const queryOptions = pick(req.query, ['page', 'limit', 'searchTerm']);
    const archiveOrders = await orderService.getArchiveOrderInRoleSaleEmployee(queryOptions);
    res.status(StatusCodes.OK).send({ success: true, message: "Lấy danh sách đơn lưu trữ thành công", data: archiveOrders})
})
module.exports = {
    handleGenerateOrderCode,
    handleCreateOrderWithProduct,
    handleGetListOrders,
    handleListOrdersForProductionEmployee,
    handleGetOrdersForProductionEmployeeByStatus,
    handleGetDetailOrderWithProducts,
    handleUpdateProductChecked,
    handleUpdateStatusForCompletedOrder,
    handleSendApprovalForCompletedOrder,
    handleGetAllOrders,
    handleApprovedByAppEmployee,
    handleSendApprovalOrderToManager,
    handleGetAllOrdersWithStatusPendingManagerApproval,
    handleGetAllOrdersPaginatedWithStatusPendingManagerApproval,
    handleApprovedByManager,
    handleUpdateOrderWithProduct,
    handleCreateOrderShipping,
    handleGetListReceivedOrders,
    handleReceivedOrderByProEmployee,
    handleDeleteOrder,
    handleGetListExchangeOrderWithPendingApproval,
    handleGetListExchangeOrders,
    handleGetListOrdersWithStatus,
    handleApprovedExchangeOrderByManager,
    handleGetListReceivedExchangeOrders,
    handleReceivedOrderByExchangeEmployee,
    handleGetListExchangeOrdersWithAwaitingPickup,
    handleUpdateDeliveryStatusByStep,
    handleGetListExchangeOrdersWithStatus,
    handleGetListOrdersForDashboard,
    handleGetTotalOrdersAndExchangeOrdersForDashboard,
    handleRejectedByManager,
    handleArchivedOrder,
    handleCancelledOrder,
    handleGetListCancellationTickets,
    handleApprovedCancellationTicketsByManager,
    handleGetArchiveOrderInRoleSaleEmployee
}