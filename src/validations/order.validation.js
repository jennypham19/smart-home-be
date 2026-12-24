const Joi = require('joi');
const createOrder = {
    body: Joi.object().keys({
        code: Joi.string().required(),
        name: Joi.string().required().messages({
            'string.empty': 'Tên đơn hàng không được để trống',
            'any.required': 'Tên khách hàng là trường bắt buộc'
        }),
        productQuantity: Joi.number().integer().required(),
        productsOrder: Joi.array().optional(),
        createdBy: Joi.string().required(),
        note: Joi.string().allow(null, ''),
        createdDate: Joi.string().required()
    })
}


// Chỉnh sửa
const updateOrder = {
    params: Joi.object().keys({
        id: Joi.string().required()
    }),
    body: Joi.object().keys({
        code: Joi.string().required(),
        name: Joi.string().required().messages({
            'string.empty': 'Tên đơn hàng không được để trống',
            'any.required': 'Tên khách hàng là trường bắt buộc'
        }),
        productQuantity: Joi.number().integer().required(),
        productsOrder: Joi.array().optional(),
        createdBy: Joi.string().required(),
    })
}


// Tick/untick 1 sản phẩm trong đơn
const updateProductChecked = {
    params: Joi.object().keys({
        productId: Joi.string().required()
    }),
    body: Joi.object().keys({
        isChecked: Joi.boolean().required().messages({
            'any.required': 'isChecked là trường bắt buộc',
            'boolean.base': 'isChecked phải là kiểu boolean'
        })
    })
}

const updateStatusForCompletedOrder = {
    params: Joi.object().keys({
        id: Joi.string().required()
    }),
    body: Joi.object().keys({
        status: Joi.string().required(),
    })
}

const updateStatusForPendingApprovalOrder = {
    params: Joi.object().keys({
        id: Joi.string().required()
    }),
    body: Joi.object().keys({
        status: Joi.string().required(),
        approvedStatus: Joi.string().required(),
        approvedBy: Joi.string().required(),
        approvedDate: Joi.string().required()
    })
}

// từ chối đơn hàng
const rejectedOrderByManager = {
    params: Joi.object().keys({
        id: Joi.string().required()
    }),
    body: Joi.object().keys({
        type: Joi.string().required(),
        status: Joi.string().required(),
        approvedStatus: Joi.string().required(),
        approvedBy: Joi.string().required(),
        rejectedDate: Joi.string().required(),
        reasonRejected: Joi.string().required()
    })
}
// tạo đơn giao nhận
const createOrderShipping = {
    body: Joi.object().keys({
    deliveryOrder: Joi.object({
        deliveryOrderCode: Joi.string().required(),
        deliveryDate: Joi.date().required(),
        shippingCarrier: Joi.string().allow(null, ''),
        shippingFee: Joi.string().required(),
        createdBy: Joi.string().uuid().required(),
        orderId: Joi.string().uuid().required()
    }).required(),

    deliveryPerson: Joi.object({
        nameDeliveryPerson: Joi.string().required(),
        phoneDeliveryPerson: Joi.string().required(),
        licensePlate: Joi.string().required(),
        addressGetDelivery: Joi.string().required()
    }).required(),

    recipient: Joi.object({
        nameRecipient: Joi.string().required(),
        phoneRecipient: Joi.string().required(),
        addressReceivedDelivery: Joi.string().required()
    }).required() 
    })
}

// tiếp nhận đơn hàng
const receivedOrderByEmployee = {
    params: Joi.object().keys({
        orderId: Joi.string().required()
    }),
    body: Joi.object().keys({
        userId: Joi.string().required(),
        status: Joi.string().required()
    })
}

// Lấy danh sách đơn hàng giao nhận có search + status
const queryOrder = {
    query: Joi.object().keys({
        page: Joi.number().integer().min(1).default(1),
        limit: Joi.number().integer().min(1).max(100).default(10),
        searchTerm: Joi.string().optional(),
        status: Joi.string().optional()
    })
}

// cập nhật trạng thái giao hàng theo từng bước (tick vòng tròn)
const updateDeliveryStatusByStep = {
    params: Joi.object().keys({
        id: Joi.string().required()
    }),
    body: Joi.object().keys({
        // Chỉ cần ở bước cuối (theo nút Thành công/Thất bại)
        result: Joi.string().valid('success', 'failed').optional().messages({
            'any.only': "result chỉ nhận 'success' hoặc 'failed'"
        })
    })
}

// Lấy danh sách đơn hàng sản xuất theo ngày hiện tại để phục vụ dashboard (không phân trang)
const queryOrderForDashboard = {
    query: Joi.object().keys({
        date: Joi.date().required()
    })
}

// Lưu trữ đơn hàng
const archivedOrder = {
    params: Joi.object().keys({
        id: Joi.string().required()
    }),
    body: Joi.object().keys({
        archivedBy: Joi.string().required(),
        archivedDate: Joi.string().required(),
        archivedReason: Joi.string().required(),
        type: Joi.string().required(),
    })
}

// hủy đơn hàng
const cancelledOrder = {
    params: Joi.object().keys({
        id: Joi.string().required()
    }),
    body: Joi.object().keys({
        cancelledBy: Joi.string().required(),
        cancelledDate: Joi.string().required(),
        cancelledReason: Joi.string().required(),
        type: Joi.string().required(),
    })
}

// Lấy danh sách phiếu yêu cầu huỷ đơn (phân trang) theo trạng thái pending_approval & approved
const queryCancellationTicketsOptions = {
    query: Joi.object().keys({
        page: Joi.number().integer().min(1).default(1),
        limit: Joi.number().integer().min(1).max(100).default(10),
        status: Joi.string().optional(),
    })
}

// Duyệt hủy đơn hàng bởi quản lý khi đơn hàng ở trạng thái đã duyệt
const approvedCancellationTicket = {
    params: Joi.object().keys({
        id: Joi.string().required()
    }),
    body: Joi.object().keys({
        approvedBy: Joi.string().required(),
        approvedDate: Joi.string().required()
    })
}

// Lấy danh sách đơn hàng cho nhân viên sản xuất theo 1 trạng thái (table) - phân trang + tìm kiếm
const queryOrdersForProductionEmployeeByStatus = {
    params: Joi.object().keys({
        id: Joi.string().required()
    }),
    query: Joi.object().keys({
        status: Joi.string().valid('pending_production', 'in_production', 'production_completed').required(),
        page: Joi.number().integer().min(1).default(1),
        limit: Joi.number().integer().min(1).max(100).default(10),
        searchTerm: Joi.string().allow('').optional()
    })
}

module.exports = {
    createOrder,
    updateProductChecked,
    updateStatusForCompletedOrder,
    updateOrder,
    createOrderShipping,
    receivedOrderByEmployee,
    updateStatusForPendingApprovalOrder,
    queryOrder,
    updateDeliveryStatusByStep,
    queryOrderForDashboard,
    rejectedOrderByManager,
    archivedOrder,
    cancelledOrder,
    queryCancellationTicketsOptions,
    approvedCancellationTicket,
    queryOrdersForProductionEmployeeByStatus
}