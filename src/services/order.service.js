const { StatusCodes } = require('http-status-codes');
const { Order, ProductOrder, Product, DeliveryOrder, DeliveryPerson, Recipient, User, ArchiveOrder, CancellationTicket } = require('../models');
const ApiError = require('../utils/ApiError');
const { Op, QueryTypes, where } = require('sequelize');
const db = require('../models');
const { broadcast } = require('../config/websocket');
const productService = require('../services/product.service');
const { getVnMonthRange, getVnDayRange } = require('../helpers/date');
const { orderTypes, orderStatus } = require('../utils/constant');
const emitServices = require('./emit.service');

// Map data lấy ra danh sách đơn hàng sản xuất
const mapDataProductionOrder = (order) => {
    return {
        id: order.id,
        code: order.code,
        name: order.name,
        productQuantity: order.product_quantity,
        process: order.process,
        status: order.status,
        createdBy: order.OrderCreatedByUser ? {
            fullName: order.OrderCreatedByUser.full_name,
            role: order.OrderCreatedByUser.role
        } : null,
        assignedTo: order.OrderAssignedToUser ? {
            fullName: order.OrderAssignedToUser.full_name,
            role: order.OrderAssignedToUser.role
        } : null,
        approvedBy: order.OrderApprovedByUser ? {
            fullName: order.OrderApprovedByUser.full_name,
            role: order.OrderApprovedByUser.role
        } : null,
        isOrderShippingCreated: order.is_order_shipping_created,
        isApproved: order.is_approved,
        isRejected: order.is_rejected,
        reasonRejected: order.reason_rejected,
        isArchived: order.is_archived,
        packingDate: order.packing_date,
        createdDate: order.created_date,
        approvedDate: order.approved_date,
        note: order.note,
        cancelledReason: order.cancelled_reason,
        rejectedDate: order.rejected_date,
        products: (order.OrderProducts ?? [])
            .filter((el) => el.order_id === order.id)
            .map((product) => {
                return{
                    id: product.id,
                    name: product.name,
                    skuCode: product.sku_code,
                    quantity: product.quantity,
                    description: product.description,
                    isChecked: product.is_checked,
                    createdAt: product.created_at,
                    updatedAt: product.updated_at,
                }
            }),
        createdAt: order.created_at,
        updatedAt: order.updated_at,
    }
}

// Lấy mã đơn hàng
const getNewOrderCode = async() => {
    try {
        const result = await db.sequelize.query(
            `
                SELECT 'DH-' || LPAD(
                    nextval('order_code_seq')::TEXT,
                    4,
                    '0'
                ) AS order_code
            `,
            {
                type: QueryTypes.SELECT,
                plain: true
            }
        );

        return result.order_code
    } catch (error) {
        throw ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Đã có lỗi xảy ra: " + error.message)
    }
}


// Tạo đơn hàng + sản phẩm
const createOrderWithProduct = async(orderBody) => {
    const transaction = await db.sequelize.transaction();
    try {
        const { code, name, productQuantity, productsOrder, createdBy, note, createdDate } = orderBody;
        // 1. Tạo mới order
        const order = await Order.create({
            code, name, product_quantity: productQuantity, created_by: createdBy, status: 'pending_manager_approval', note, created_date: createdDate
        }, { transaction });

        // 2. Lưu sản phẩm đơn hàng
        for(const product of productsOrder){
            await ProductOrder.create({
                sku_code: product.skuCode,
                name: product.name,
                quantity: product.quantity,
                description: product.description,
                order_id: order.id
            }, { transaction })
        }
        await transaction.commit();

        await emitOrdersUpdated(order);
        await emitAllOrderUpdated();
        await emitOrdersUpdatedForDashboard()
    } catch (error) {
        await transaction.rollback();
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message)
    }
}

// Chỉnh sửa đơn hàng + sản phẩm
const updateOrderWithProduct = async(id, orderBody) => {
    const transaction = await db.sequelize.transaction();
    try {
        const { code, name, productQuantity, productsOrder, createdBy } = orderBody;
        // 1. Lấy thông tin đơn hàng
        const orderDB = await Order.findByPk(id, { transaction });
        if(!orderDB) {
            throw new ApiError(StatusCodes.NOT_FOUND, "Không tồn tại bản ghi nào.")
        }
        // 2. Cập nhật lại thông tin order
        await orderDB.update({
            code,
            name,
            product_quantity: productQuantity,
            created_by: createdBy
        }, { transaction });

        // 3. Xóa danh sách sản phẩm cũ của đơn hàng
        await ProductOrder.destroy({
            where: {
                order_id: id
            },
            transaction
        });

        // 4. Thêm danh sách sản phẩm mới
        if (productsOrder?.length > 0) {
            const productData = productsOrder.map((product) => ({
                sku_code: product.skuCode,
                name: product.name,
                quantity: product.quantity,
                description: product.description,
                order_id: id
            }));

            await ProductOrder.bulkCreate(productData, {
                transaction
            });
        }

        // 5. Commit transaction
        await transaction.commit();

        await emitOrdersUpdated(orderDB);
        await emitAllOrderUpdated()
    } catch (error) {
        await transaction.rollback();
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message)
    }
}

// Tạo đơn hàng giao nhận
const createOrderShipping = async(orderBody) => {
    const transaction = await db.sequelize.transaction();
    try {
        const { deliveryOrder, deliveryPerson, recipient } = orderBody 
        // 1. Kiểm tra xem thông tin người giao hàng và người nhận hàng có tồn tại không thông qua phone
        const deliveryPersonDB = await DeliveryPerson.findOne({
            where: { phone: deliveryPerson.phoneDeliveryPerson },
            transaction, 
        })
        const recipientDB = await Recipient.findOne({
            where: { phone: recipient.phoneRecipient },
            transaction
        })

        // 1.1. Nếu tồn tại thì không thêm mới, chỉ thêm mới bản ghi deliveryOrder
        if(deliveryPersonDB && recipientDB){
            // Tạo đơn giao nhận
            await DeliveryOrder.create({
                delivery_order_code: deliveryOrder.deliveryOrderCode,
                order_id: deliveryOrder.orderId,
                delivery_person_id: deliveryPersonDB.id,
                recipient_id: recipientDB.id,
                delivery_date: deliveryOrder.deliveryDate,
                shipping_fee: deliveryOrder.shippingFee,
                shipping_carrier: deliveryOrder.shippingCarrier ? deliveryOrder.shippingCarrier : null,
                created_by: deliveryOrder.createdBy,
                address: deliveryPerson.addressGetDelivery
            }, { transaction })
        }

        // 1.2. Nếu không tồn tại thì thêm cả 3 bản ghi
        if(!deliveryPersonDB && !recipientDB){
            // Tạo người giao hàng
            const newDeliveryPersonDB = await DeliveryPerson.create({
                full_name: deliveryPerson.nameDeliveryPerson,
                phone: deliveryPerson.phoneDeliveryPerson,
                license_plate: deliveryPerson.licensePlate
            }, { transaction })

            // Tạo người nhận hàng
            const newRecipientDB = await Recipient.create({
                full_name: recipient.nameRecipient,
                phone: recipient.phoneRecipient,
                address: recipient.addressReceivedDelivery
            }, { transaction })

            // Tạo đơn giao nhận
            await DeliveryOrder.create({
                delivery_order_code: deliveryOrder.deliveryOrderCode,
                order_id: deliveryOrder.orderId,
                delivery_person_id: newDeliveryPersonDB.id,
                recipient_id: newRecipientDB.id,
                delivery_date: deliveryOrder.deliveryDate,
                shipping_fee: deliveryOrder.shippingFee,
                shipping_carrier: deliveryOrder.shippingCarrier ? deliveryOrder.shippingCarrier : null,
                created_by: deliveryOrder.createdBy,
                address: deliveryPerson.addressGetDelivery
            }, { transaction })
        }

        // 2. Cập nhật trường is_order_shipping_created trong bảng Orders
        const orderDB = await Order.findByPk(deliveryOrder.orderId, { transaction });
        orderDB.is_order_shipping_created = true,
        await orderDB.save({ transaction })

        // 3. Xác nhận transaction
        await transaction.commit();
        await emitOrdersUpdated(orderDB);
        await emitOrdersUpdatedForDashboard();
    } catch (error) {
        await transaction.rollback();
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);  
    }
}

// Lấy dữ liệu mới nhất và broadcast tới tất cả client để cập nhật data + statusCounts realtime
const emitProductionOrdersUpdated = async(id) => {
    try {
        const list = await getListOrdersForProductionEmployee(id);
        broadcast('production_orders:updated', list);
    } catch (error) {
        // Không để lỗi broadcast làm hỏng luồng chính (đơn đã được tạo thành công)
        console.error('Lỗi khi broadcast production_orders:updated: ' + error.message);
    }
}


const emitOrdersUpdated = async(order) => {
    try {
        broadcast('orders:updated', {
            type: 'ORDER_UPDATED',
            orderId: order?.id || null,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        // Không để lỗi broadcast làm hỏng luồng chính (đơn đã được tạo thành công)
        console.error('Lỗi khi broadcast production_orders:updated: ' + error.message);
    }
}

const emitAllOrderUpdated = async() => {
    try {
        const data = await getAllOrders();
    } catch (error) {
        // Không để lỗi broadcast làm hỏng luồng chính (đơn đã được tạo thành công)
        console.error('Lỗi khi broadcast production_orders:updated: ' + error.message);
    }
}

// Lấy dữ liệu mới nhất cho đơn giao nhận và broadcast tới nhân viên sale và quản lý
const emitExchangeOrdersUpdated = async(exchangeOrder) => {
    try {
        const dataExchangeOrdersForSale = { type: 'EXCHANGE_ORDERS_UPDATED_FOR_SALE', orderId: exchangeOrder?.id || null, timestamp: new Date().toISOString() };
        const dataExchangeOrdersForManager = { type: 'EXCHANGE_ORDERS_UPDATED_FOR_MANAGER', orderId: exchangeOrder?.id || null, timestamp: new Date().toISOString() };
        const dataExchangeOrdersForAwaitingPickup = { type: 'EXCHANGE_ORDERS_UPDATED_FOR_AWAITING_PICKUP', orderId: exchangeOrder?.id || null, timestamp: new Date().toISOString() };
        broadcast('exchange_orders_sale:updated', dataExchangeOrdersForSale);
        broadcast('exchange_orders_manager:updated', dataExchangeOrdersForManager);
        broadcast('exchange_orders_awaiting_pickup:updated', dataExchangeOrdersForAwaitingPickup);
    } catch (error) {
        // Không để lỗi broadcast làm hỏng luồng chính (đơn đã được tạo thành công) 
        console.error('Lỗi khi broadcast exchange_orders:updated: ' + error.message);
    }
}

// Cập nhật lại dữ liệu mới nhất cho dashboard
const emitOrdersUpdatedForDashboard = async() => {
    try {
        broadcast('orders-for-dashboard:updated', {
            type: 'ORDER_FOR_DASHBOARD_UPDATED',
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        // Không để lỗi broadcast làm hỏng luồng chính (đơn đã được tạo thành công)
        console.error('Lỗi khi broadcast production_orders:updated: ' + error.message);
    }
}


// Cập nhật lại dữ liệu mới nhất cho chức năng duyệt sản xuất ở role quản lý
const emitProductionOrderInRoleManager = async() => {
    try {
        broadcast('production-orders-in-role-manager:updated', {
            type: 'PRODUCTION_ORDERS_IN_ROLE_MANAGER_UPDATED',
            timestamp: new Date().toISOString()
        })
    } catch (error) {
        console.error("Lỗi khi broadcast production-orders-in-role-manager:updated:  " + error.message)
    }
}

// Lấy danh sách đơn hàng + sản phẩm
const getListOrderWithProduct = async(id, queryOptions) => {
    try {
        const { searchTerm, status } = queryOptions;
        const page = Number(queryOptions.page) || 1; 
        const limit = Number(queryOptions.limit) || 10;

        const offset = (page - 1) * limit;
        const whereClause = { created_by: id };
        if(status && status !== 'all'){
            whereClause.status = status;
        }
        
        if(searchTerm){
            whereClause[Op.or] = [
                { code: { [Op.iLike]: `%${searchTerm}%` }},
                { name: { [Op.iLike]: `%${searchTerm}%` }}
            ]
        };

        const { count, rows: ordersBD } = await Order.findAndCountAll({
            where: {
                ...whereClause,
                is_archived: false,
                is_actived: true
            },
            include: [
                {
                    model: ProductOrder,
                    as: 'OrderProducts'
                },
                {
                    model: User,
                    as: 'OrderCreatedByUser'
                }
            ],
            limit,
            offset,
            order: [[ 'created_at', 'DESC']],
            distinct: true
        })
        const totalPages = Math.ceil(count/limit);
        const orders = ordersBD.map((order) => {
            const newOrder = order.toJSON();
            return mapDataProductionOrder(newOrder)
        })
        return {
            data: orders,
            totalPages,
            currentPage: page,
            total: count
        }
        
        
    } catch (error) {
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi khi lấy ra danh sách: ' + error.message);
    }
}

// Lấy danh sách đơn hàng sản xuất theo ngày hiện tại để phục vụ dashboard quản lý (không phân trang)
const getListOrdersForDashboard = async(date) => {
    try {
        // Khoảng thời gian của ngày (theo giờ VN) -> đổi sang instant UTC để query
        const { start, end, label } = getVnDayRange(date);

        const ordersBD = await Order.findAll({
            where: {
                created_at: { [Op.between]: [start, end] },
                status: 'pending_manager_approval'
            },
            include: [
                {
                    model: ProductOrder,
                    as: 'OrderProducts'
                },
                {
                    model: User,
                    as: 'OrderCreatedByUser'
                }
            ],
            order: [[ 'created_at', 'DESC']],
        });

        const exchangeOrdersDB = await DeliveryOrder.findAll({
            where: {
                created_at: { [Op.between]: [start, end]},
                delivery_status: 'pending_approval'
            },
            include: [
                {
                    model: Order,
                    as: 'DeliveryOrderInfo',
                    include: [{ model: ProductOrder, as: 'OrderProducts' }]
                },
                {
                    model: DeliveryPerson,
                    as: 'DeliveryPerson'
                },
                {
                    model: Recipient,
                    as: 'Recipient'
                },
                {
                    model: User,
                    as: 'DeliveryCreatedByUser'
                }
            ],
            order: [[ 'created_at', 'DESC']],
        })

        // Lấy đơn hàng sản xuất theo ngày hôm nay
        const orders = ordersBD.map((order) => {
            const newOrder = order.toJSON();
            return mapDataProductionOrder(newOrder)
        });

        // Lấy đơn hàng giao nhận theo ngày hôm nay
        const exchangeOrders = exchangeOrdersDB.map((exchangeOrder) => {
            const newExchangeOrder = exchangeOrder.toJSON();
            return {
                id: newExchangeOrder.id,
                deliveryOrderCode: newExchangeOrder.delivery_order_code,
                deliveryOrderName: newExchangeOrder.delivery_order_code.split("-")[1],
                order: {
                    id: newExchangeOrder.DeliveryOrderInfo.id,
                    code: newExchangeOrder.DeliveryOrderInfo.code,
                    name: newExchangeOrder.DeliveryOrderInfo.name,
                    productQuantity: newExchangeOrder.DeliveryOrderInfo.product_quantity,
                    process: newExchangeOrder.DeliveryOrderInfo.process,
                    status: newExchangeOrder.DeliveryOrderInfo.status,
                    createdBy: newExchangeOrder.DeliveryOrderInfo.created_by,
                    isOrderShippingCreated: newExchangeOrder.DeliveryOrderInfo.is_order_shipping_created,
                    products: (newExchangeOrder.DeliveryOrderInfo.OrderProducts ?? [])
                        .filter((el) => el.order_id === newExchangeOrder.DeliveryOrderInfo.id)
                        .map((product) => {
                            return{
                                id: product.id,
                                name: product.name,
                                skuCode: product.sku_code,
                                quantity: product.quantity,
                                description: product.description,
                                isChecked: product.is_checked,
                                createdAt: product.created_at,
                                updatedAt: product.updated_at,
                            }
                        }),
                },
                deliveryPerson: {
                    id: newExchangeOrder.DeliveryPerson.id,
                    fullName: newExchangeOrder.DeliveryPerson.full_name,
                    phone: newExchangeOrder.DeliveryPerson.phone,
                    vehicleType: newExchangeOrder.DeliveryPerson.vehicle_type,
                    licensePlate: newExchangeOrder.DeliveryPerson.license_plate,
                },
                recipient: {
                    id: newExchangeOrder.Recipient.id,
                    fullName: newExchangeOrder.Recipient.full_name,
                    phone: newExchangeOrder.Recipient.phone,
                    email: newExchangeOrder.Recipient.email ?? null,
                    address: newExchangeOrder.Recipient.address
                },
                deliveryDate: newExchangeOrder.delivery_date,
                deliveryStatus: newExchangeOrder.delivery_status,
                shippingFee: newExchangeOrder.shipping_fee,
                shippingCarrier: newExchangeOrder.shipping_carrier,
                address: newExchangeOrder.address,
                createdAt: newExchangeOrder.created_at,
                updatedAt: newExchangeOrder.updated_at
            }
        });
        return {
            date: label,       // ngày đang xem (YYYY-MM-DD, giờ VN)
            order: {
                orders,
                total: orders.length
            },
            exchangeOrder: {
                exchangeOrders,
                total: exchangeOrders.length
            }
        }
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);
    }
}

// Lấy tổng số lượng đơn sản xuất + đơn giao nhận đã duyệt/bị từ chối theo tháng hiện tại để phục vụ dashboard 
const getTotalOrdersAndExchangeOrdersForDashboard = async(date) => {
    try {
        // Khoảng thời gian của tháng (theo giờ VN) -> instant UTC để query
        const { start, end, label } = getVnMonthRange(date);
        const createdInMonth = { created_at: { [Op.between]: [start, end] } };

        // Đếm song song: đơn sản xuất (Order) + đơn giao nhận (DeliveryOrder) theo is_approved / is_rejected
        const [
            orderApproved,
            orderRejected,
            exchangeApproved,
            exchangeRejected
        ] = await Promise.all([
            Order.count({ where: { ...createdInMonth, is_approved: true } }),
            Order.count({ where: { ...createdInMonth, is_rejected: true } }),
            DeliveryOrder.count({ where: { ...createdInMonth, is_approved: true } }),
            DeliveryOrder.count({ where: { ...createdInMonth, is_rejected: true } }),
        ]);

        const totalApproved = orderApproved + exchangeApproved; // tổng đã duyệt
        const totalRejected = orderRejected + exchangeRejected; // tổng bị từ chối

        return {
            month: label, // tháng đang xem (YYYY-MM, giờ VN)
            order: {
                approved: orderApproved,
                rejected: orderRejected
            },
            exchange: {
                approved: exchangeApproved,
                rejected: exchangeRejected
            },
            total: {
                approved: totalApproved,
                rejected: totalRejected,
                all: totalApproved + totalRejected
            }
        }
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Đã có lỗi xảy ra: " + error.message)
    }
}

// Lấy danh sách đơn hàng + sản phẩm có trạng thái đã duyệt
const getListReceivedOrder = async(queryOptions) => {
    try {
        const { searchTerm } = queryOptions;
        const page = Number(queryOptions.page) || 1; 
        const limit = Number(queryOptions.limit) || 10;
        const offset = (page - 1) * limit;
        const whereClause = { status:  'manager_approved', is_actived: true };
        if(searchTerm){
            whereClause[Op.or] = [
                { code: { [Op.iLike]: `%${searchTerm}%` }},
                { name: { [Op.iLike]: `%${searchTerm}%` }}
            ]
        };

        const { count, rows: ordersBD } = await Order.findAndCountAll({
            where: whereClause,
            include: [
                {
                    model: ProductOrder,
                    as: 'OrderProducts'
                },
                {
                    model: User,
                    as: "OrderCreatedByUser"
                },
                {
                    model: User,
                    as: 'OrderApprovedByUser'
                }
            ],
            limit,
            offset,
            order: [[ 'created_at', 'DESC']],
            distinct: true
        })
        const totalPages = Math.ceil(count/limit);
        const orders = ordersBD.map((order) => {
            const newOrder = order.toJSON();
            return mapDataProductionOrder(newOrder)
        })
        return {
            data: orders,
            totalPages,
            currentPage: page,
            total: count
        }
        
        
    } catch (error) {
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi khi lấy ra danh sách: ' + error.message);
    }
}

// Lấy toàn bộ đơn hàng theo trạng thái approved (không phân trang)
const getAllOrders = async() => {
    try {
        const orderDB = await Order.findAll({
            where: {
                status: 'production_completed'
            },
            include: [
                {
                    model: ProductOrder,
                    as: 'OrderProducts'
                },
                {
                    model: User,
                    as: "OrderCreatedByUser"
                },
                {
                    model: User,
                    as: 'OrderApprovedByUser'
                }
            ],
            order: [[ 'created_at', 'DESC']],
            distinct: true
        });
        return orderDB.map((order) => {
            const newOrder = order.toJSON();
            return mapDataProductionOrder(newOrder)
        });
    } catch (error) {
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi khi lấy toàn bộ đơn hàng: ' + error.message);
    }
}

// Lấy toàn bộ đơn hàng theo trạng thái pending_manager_approval cho role quản lý (không phân trang)
const getAllOrdersWithStatusPendingManagerApproval = async() => {
    try {
        const orderDB = await Order.findAll({
            where: {
                status: 'pending_manager_approval'
            },
            include: [
                {
                    model: ProductOrder,
                    as: 'OrderProducts'
                },
                {
                    model: User,
                    as: 'OrderCreatedByUser'
                }
            ],
            order: [[ 'created_at', 'DESC']],
            distinct: true
        });
        return orderDB.map((order) => {
            const newOrder = order.toJSON();
            return mapDataProductionOrder(newOrder)
        });
    } catch (error) {
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi khi lấy toàn bộ đơn hàng: ' + error.message);
    }
}

// Lấy toàn bộ đơn hàng theo trạng thái pending_manager_approval cho role quản lý (Có phân trang)
const getAllOrdersPaginatedWithStatusPendingManagerApproval = async(queryOptions) => {
    try {
        const { searchTerm } = queryOptions;
        const page = Number(queryOptions.page) || 1; 
        const limit = Number(queryOptions.limit) || 10;

        const offset = (page - 1) * limit;
        const { count, rows: ordersBD } = await Order.findAndCountAll({
            where: {
                status: 'pending_manager_approval'
            },
            limit,
            offset,
            include: [
                {
                    model: ProductOrder,
                    as: 'OrderProducts'
                },
                {
                    model: User,
                    as: 'OrderCreatedByUser'
                }
            ],
            order: [[ 'created_at', 'DESC']],
            distinct: true
        });
        const totalPages = Math.ceil(count/limit);
        const orders = ordersBD.map((order) => {
            const newOrder = order.toJSON();
            return mapDataProductionOrder(newOrder)
        });
        return {
            data: orders,
            totalPages,
            currentPage: page,
            total: count
        }
    } catch (error) {
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi khi lấy toàn bộ đơn hàng: ' + error.message);
    }
}

// Lấy danh sách đơn hàng cho nhân viên sản xuất: nhóm theo 3 trạng thái + tổng số lượng từng trạng thái
const getListOrdersForProductionEmployee = async(id) => {
    try {
        // 3 trạng thái dành cho nhân viên sản xuất
        const productionStatuses = ['pending_production', 'in_production', 'production_completed'];

        // Lấy tất cả đơn hàng thuộc 3 trạng thái trên
        const ordersBD = await Order.findAll({
            where: {
                status: { [Op.in]: productionStatuses },
                assigned_to: id
            },
            include: [
                {
                    model: ProductOrder,
                    as: 'OrderProducts'
                },
                {
                    model: User,
                    as: 'OrderCreatedByUser'
                },
                {
                    model: User,
                    as: 'OrderAssignedToUser'
                },
                {
                    model: User,
                    as: 'OrderApprovedByUser'
                }
            ],
            order: [['created_at', 'DESC']],
            distinct: true
        });

        // Map về dạng trả ra cho FE
        const mapOrder = (order) => {
            const newOrder = order.toJSON();
            return mapDataProductionOrder(newOrder)
        };

        // Nhóm đơn hàng theo từng trạng thái (tương ứng 3 cột trên giao diện)
        const data = {
            pending_production: [],
            in_production: [],
            production_completed: []
        };
        ordersBD.forEach((order) => {
            const mapped = mapOrder(order);
            data[mapped.status].push(mapped);
        });

        // Tổng số lượng từng trạng thái (hiển thị badge trên đầu mỗi cột)
        const statusCounts = {
            pending_production: data.pending_production.length,
            in_production: data.in_production.length,
            production_completed: data.production_completed.length
        };
        const list = {
            data,
            statusCounts
        }
        return list;
    } catch (error) {
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi khi lấy ra danh sách đơn hàng cho nhân viên sản xuất: ' + error.message);
    }
}

// Lấy danh sách đơn hàng cho nhân viên sản xuất theo 1 trạng thái (table) - có phân trang + tìm kiếm
// Dùng khi bấm "Xem tất cả" ở từng cột kanban
const getOrdersForProductionEmployeeByStatus = async(id, queryOptions = {}) => {
    try {
        const { status, searchTerm } = queryOptions;
        const page = Number(queryOptions.page) || 1;
        const limit = Number(queryOptions.limit) || 10;
        const offset = (page - 1) * limit;

        // Chỉ chấp nhận đúng 1 trong 3 trạng thái sản xuất
        const productionStatuses = ['pending_production', 'in_production', 'production_completed'];
        if(!status || !productionStatuses.includes(status)){
            throw new ApiError(StatusCodes.BAD_REQUEST, 'Trạng thái không hợp lệ. Chỉ chấp nhận: ' + productionStatuses.join(', '));
        }

        // Điều kiện lọc: đơn được giao cho nhân viên + đúng trạng thái
        const whereClause = {
            status,
            assigned_to: id
        };
        if(searchTerm){
            whereClause[Op.or] = [
                { code: { [Op.iLike]: `%${searchTerm}%` } },
                { name: { [Op.iLike]: `%${searchTerm}%` } }
            ];
        }

        const { count, rows: ordersBD } = await Order.findAndCountAll({
            where: whereClause,
            include: [
                {
                    model: ProductOrder,
                    as: 'OrderProducts'
                },
                {
                    model: User,
                    as: 'OrderCreatedByUser'
                },
                {
                    model: User,
                    as: 'OrderAssignedToUser'
                },
                {
                    model: User,
                    as: 'OrderApprovedByUser'
                }
            ],
            limit,
            offset,
            order: [['created_at', 'DESC']],
            distinct: true
        });

        const totalPages = Math.ceil(count / limit);
        const data = ordersBD.map((order) => mapDataProductionOrder(order.toJSON()));

        return {
            data,
            totalPages,
            currentPage: page,
            total: count
        };
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi khi lấy ra danh sách đơn hàng cho nhân viên sản xuất: ' + error.message);
    }
}

// Lấy danh sách đơn hàng sản xuất theo trạng thái đã duyệt, chờ sản xuất, đang sản xuất, đã sản xuất, bị từ chối
const getListOrdersWithStatus = async(queryOptions) => {
    try {
        const { searchTerm, status } = queryOptions;
        const page = Number(queryOptions.page) || 1; 
        const limit = Number(queryOptions.limit) || 10;

        const offset = (page - 1) * limit;
        const orderStatuses = ['manager_approved', 'pending_production', 'in_production', 'production_completed', 'manager_rejected'];
        const whereClause = { status: { [Op.in]: orderStatuses } };
        if(status && status !== 'all'){
            whereClause.status = status;
        }
        if(searchTerm){
            whereClause[Op.or] = [
                { code: { [Op.iLike]: `%${searchTerm}%` }},
                { name: { [Op.iLike]: `%${searchTerm}%` }}
            ]
        };
        const { count, rows: ordersBD } = await Order.findAndCountAll({
            where: whereClause,
            limit,
            offset,
            include: [
                {
                    model: ProductOrder,
                    as: 'OrderProducts'
                },
                {
                    model: User,
                    as: 'OrderCreatedByUser'
                },
                {
                    model: User,
                    as: 'OrderApprovedByUser'
                },
                {
                    model: User,
                    as: 'OrderAssignedToUser'
                }
            ],
            order: [[ 'created_at', 'DESC']],
            distinct: true
        });
        const totalPages = Math.ceil(count/limit);
        const orders = ordersBD.map((order) => {
            const newOrder = order.toJSON();
            return mapDataProductionOrder(newOrder)
        });
        return {
            data: orders,
            totalPages,
            currentPage: page,
            total: count
        }
    } catch (error) {
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Đã có lỗi xảy ra khi lấy danh sách: " + error.message)
    }
}

// Lấy danh sách đơn hàng giao nhận theo trạng thái đã duyệt, chờ lấy hàng, đã lấy hàng, đang giao, đã giao, giao thành công, bị từ chối

const getListExchangeOrdersWithStatus = async(queryOptions) => {
    try {
        const { searchTerm, status } = queryOptions;
        const page = Number(queryOptions.page) || 1; 
        const limit = Number(queryOptions.limit) || 10;

        const offset = (page - 1) * limit;  
        const orderStatuses = ['manager_approved', 'awaiting_pickup', 'picked_up', 'out_for_delivery', 'delivered', 'delivery_failed', 'rejected', 'manager_rejected'];
        const whereClause = { delivery_status: { [Op.in]: orderStatuses } };
        if(status && status !== 'all'){
            whereClause.delivery_status = status;
        }
        if(searchTerm){
            whereClause[Op.or] = [
                { delivery_order_code: { [Op.iLike]: `%${searchTerm}%` }},
            ]
        };
        const { count, rows: exchangeOrdersBD } = await DeliveryOrder.findAndCountAll({
            where: whereClause,
            limit,
            offset,
            include: [
                {
                    model: Order,
                    as: 'DeliveryOrderInfo',
                    include: [{ model: ProductOrder, as: 'OrderProducts' }]
                },
                {
                    model: DeliveryPerson,
                    as: 'DeliveryPerson'
                },
                {
                    model: Recipient,
                    as: 'Recipient'
                },
                {
                    model: User,
                    as: 'DeliveryCreatedByUser'
                }
            ],
            order: [[ 'created_at', 'DESC']],
            distinct: true
        })
        const totalPages = Math.ceil(count/limit);
        const exchangeOrders = exchangeOrdersBD.map((exchangeOrder) => {
            const newExchangeOrder = exchangeOrder.toJSON();
            return {
                id: newExchangeOrder.id,
                deliveryOrderCode: newExchangeOrder.delivery_order_code,
                deliveryOrderName: newExchangeOrder.delivery_order_code.split("-")[1],
                order: {
                    id: newExchangeOrder.DeliveryOrderInfo.id,
                    code: newExchangeOrder.DeliveryOrderInfo.code,
                    name: newExchangeOrder.DeliveryOrderInfo.name,
                    productQuantity: newExchangeOrder.DeliveryOrderInfo.product_quantity,
                    process: newExchangeOrder.DeliveryOrderInfo.process,
                    status: newExchangeOrder.DeliveryOrderInfo.status,
                    createdBy: newExchangeOrder.DeliveryOrderInfo.created_by,
                    isOrderShippingCreated: newExchangeOrder.DeliveryOrderInfo.is_order_shipping_created,
                    products: (newExchangeOrder.DeliveryOrderInfo.OrderProducts ?? [])
                        .filter((el) => el.order_id === newExchangeOrder.DeliveryOrderInfo.id)
                        .map((product) => {
                            return{
                                id: product.id,
                                name: product.name,
                                skuCode: product.sku_code,
                                quantity: product.quantity,
                                description: product.description,
                                isChecked: product.is_checked,
                                createdAt: product.created_at,
                                updatedAt: product.updated_at,
                            }
                        }),
                },
                deliveryPerson: {
                    id: newExchangeOrder.DeliveryPerson.id,
                    fullName: newExchangeOrder.DeliveryPerson.full_name,
                    phone: newExchangeOrder.DeliveryPerson.phone,
                    vehicleType: newExchangeOrder.DeliveryPerson.vehicle_type,
                    licensePlate: newExchangeOrder.DeliveryPerson.license_plate,
                },
                recipient: {
                    id: newExchangeOrder.Recipient.id,
                    fullName: newExchangeOrder.Recipient.full_name,
                    phone: newExchangeOrder.Recipient.phone,
                    email: newExchangeOrder.Recipient.email ?? null,
                    address: newExchangeOrder.Recipient.address
                },
                deliveryDate: newExchangeOrder.delivery_date,
                deliveryStatus: newExchangeOrder.delivery_status,
                shippingFee: newExchangeOrder.shipping_fee,
                shippingCarrier: newExchangeOrder.shipping_carrier,
                address: newExchangeOrder.address,
                createdAt: newExchangeOrder.created_at,
                updatedAt: newExchangeOrder.updated_at
            }
        });
        return {
            data: exchangeOrders,
            totalPages,
            currentPage: page,
            total: count
        }
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Đã có lỗi xảy ra: " + error.message)
    }
}

// Lấy danh sách chi tiết đơn hàng
const getDetailOrderWithProduct = async(id) => {
    try {
        const orderDB = await Order.findByPk(id, {
            include: [
                {
                    model: ProductOrder,
                    as: 'OrderProducts'
                },
                {
                    model: User,
                    as: 'OrderCreatedByUser'
                },
                {
                    model: User,
                    as: 'OrderAssignedToUser'
                },
                {
                    model: User,
                    as: 'OrderApprovedByUser'
                }
            ],
            order: [['created_at', 'DESC']],
            distinct: true
        });
        if(!orderDB){
            throw new(StatusCodes.NOT_FOUND, "Không tồn tại bản ghi này");
        }
        const newOrder = orderDB.toJSON();
        const order = mapDataProductionOrder(newOrder)
        return order
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Đã có lỗi xảy ra: " + error.message )
    }
}

// Tick/untick 1 sản phẩm trong đơn.
// - Trừ/hoàn tồn kho của Product (match theo tên: ProductOrder.name === Product.name, vì ProductOrder chưa có product_id)
// - Tick mà không đủ tồn kho -> chặn, báo lỗi
// - Tính lại process (1 chữ số thập phân) + cập nhật status đơn
// - Trả về chi tiết đơn đã cập nhật, đồng thời broadcast realtime cho màn hình 3 cột
const updateProductChecked = async(productOrderId, isChecked) => {
    const transaction = await db.sequelize.transaction();
    try {
        // 1. Lấy sản phẩm trong đơn
        const productOrder = await ProductOrder.findByPk(productOrderId, { transaction });
        if(!productOrder){
            throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy sản phẩm trong đơn hàng');
        }

        // 2. Trạng thái không đổi -> không động vào kho (idempotent), trả về luôn
        if(productOrder.is_checked === isChecked){
            await transaction.commit();
            return await getDetailOrderWithProduct(productOrder.order_id);
        }

        // 3. Tìm sản phẩm trong kho theo mã sku + khóa dòng để tránh race khi nhiều người cùng tick
        const product = await Product.findOne({
            where: { sku_code: productOrder.sku_code },
            transaction,
            lock: transaction.LOCK.UPDATE
        });
        if(!product){
            throw new ApiError(StatusCodes.BAD_REQUEST, `Không tìm thấy sản phẩm "${productOrder.name}" trong kho`);
        }

        const qty = productOrder.quantity;
        if(isChecked){
            // Tick -> trừ kho, chặn nếu không đủ
            if(product.amount < qty){
                throw new ApiError(StatusCodes.BAD_REQUEST, `Sản phẩm "${product.name}" không đủ tồn kho (còn ${product.amount}, cần ${qty})`);
            }
            product.amount -= qty;
        }else{
            // Untick -> hoàn kho
            product.amount += qty;
        }
        product.status = product.amount <= 0 ? 'out_of_stock' : 'in_stock';
        await product.save({ transaction });

        // 4. Cập nhật trạng thái tick của sản phẩm trong đơn
        productOrder.is_checked = isChecked;
        await productOrder.save({ transaction });

        // 5. Tính lại process + status của đơn
        const orderId = productOrder.order_id;
        const productsOfOrder = await ProductOrder.findAll({ where: { order_id: orderId }, transaction });
        const total = productsOfOrder.length;
        const checkedCount = productsOfOrder.filter((p) => p.is_checked).length;
        // process = 100 / tổng số sản phẩm * số đã tick, giữ 1 chữ số thập phân
        const process = total > 0 ? Math.round((checkedCount / total) * 1000) / 10 : 0;

        const order = await Order.findByPk(orderId, { transaction });
        order.process = process;
        // 0% -> chờ sản xuất; >0% -> đang sản xuất (đạt 100% vẫn giữ in_production, "Hoàn thành" là thao tác riêng)
        order.status = process === 0 ? 'pending_production' : 'in_production';
        await order.save({ transaction });

        await transaction.commit();

        // 6. Broadcast sau khi commit để client nhận dữ liệu mới nhất
        await emitProductionOrdersUpdated(order.assigned_to);           // màn hình 3 cột (process/status)
        await emitServices.emitListOrderForProductionEmployeeByStatus(order.assigned_to) // màn danh sách đơn hàng theo trạng thái của role nhân viên sản xuất
        await productService.emitAmountProductUpdated(); // danh sách tồn kho (amount)
        await emitOrdersUpdated(order); // danh sách đơn hàng

        // 7. Trả về chi tiết đơn đã cập nhật
        return await getDetailOrderWithProduct(orderId);
    } catch (error) {
        await transaction.rollback();
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);
    }
}

// cập nhật trạng thái cho đơn khi hoàn thành
const updateStatusForOrderCompleted = async(id, status) => {
    try {
        const order = await Order.findByPk(id);
        order.status = status,
        await order.save()
        await emitProductionOrdersUpdated(order.assigned_to);           // màn hình 3 cột (process/status)
        await emitServices.emitListOrderForProductionEmployeeByStatus(order.assigned_to)
        await emitOrdersUpdated(order); // danh sách đơn hàng
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);  
    }
}

// gửi duyệt cho đơn hoàn thành
const sendApprovalForOrderCompleted = async(id, status) => {
    try {
        const order = await Order.findByPk(id);
        order.status = status,
        await order.save()
        await emitProductionOrdersUpdated(order.assigned_to);           // màn hình 3 cột (process/status)
        await emitOrdersUpdated(order); // danh sách đơn hàng
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);  
    }
}

// duyệt đơn bởi nhân viên tạo đơn
const approvedByAppEmployee = async(id, status) => {
    try {
        const order = await Order.findByPk(id);
        order.status = status,
        await order.save()        
        await emitOrdersUpdated(order); // danh sách đơn hàng
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);  
    }
}

// gửi đơn lên chờ quản lý duyệt
const sendApprovalOrderToManager = async(id, status) => {
    try {
        const order = await Order.findByPk(id);
        order.status = status,
        await order.save()        
        // await emitOrdersUpdated(); // danh sách đơn hàng
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);  
    }
}

// duyệt đơn bởi quản lý
const approvedByManager = async(id, body) => {
    try {
        const order = await Order.findByPk(id);
        order.status = body.status,
        order.approved_by = body.approvedBy,
        order.is_approved = true
        order.approved_date = body.approvedDate
        await order.save()        
        await emitOrdersUpdated(order); // danh sách đơn hàng
        await emitOrdersUpdatedForDashboard()
        await emitProductionOrderInRoleManager();
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);  
    }
}

// Xử lý phần tiếp nhận đơn
/*
    1. Tìm kiếm đơn hàng theo id đơn hàng được truyền vào
    2. Kiểm tra assigned_to
    2.1. Nếu assigned_to === null => gắn id của nhân viên sản xuất truyền vào, bắn emit
    2.2. Nếu tồn tại assigned_to => bắn thông báo
*/
const receivedOrderByProEmployee = async(orderId, payload) => {
    try {
        const orderDB = await Order.findByPk(orderId);
        if(!orderDB) {
            throw new ApiError(StatusCodes.NOT_FOUND, "Không tồn tại bản ghi nào.")
        }
        if(orderDB.cancelled_reason){
            throw new ApiError(StatusCodes.BAD_REQUEST, "Bạn không thể tiếp nhận do đơn hàng đã ở trạng thái yêu cầu hủy.")
        }
        if(orderDB.assigned_to){
            if(orderDB.assigned_to === payload.userId){
                throw new ApiError(StatusCodes.BAD_REQUEST, "Đơn hàng này đã được chính bạn tiếp nhận.")
            } else{
                const userDB = await User.findByPk(orderDB.assigned_to)
                throw new ApiError(StatusCodes.BAD_REQUEST, `Đơn hàng này đã được nhân viên ${userDB.full_name} tiếp nhận.`)                
            }
        }
        if(!orderDB.assigned_to){
            orderDB.assigned_to = payload.userId
            orderDB.status = payload.status
            await orderDB.save()
        }

        await emitOrdersUpdated(orderDB)
        await emitProductionOrdersUpdated(orderDB.assigned_to);           // màn hình 3 cột (process/status)
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);  
    }
}

// Xóa đơn hàng ở trạng thái chờ quản lý phê duyệt
const deleteOrder = async(id) => {
    const transaction = await db.sequelize.transaction();
    try {
        const orderDB = await Order.findByPk(id, { transaction });
        if(!orderDB){
            throw new ApiError(StatusCodes.NOT_FOUND, "Không tồn tại bản ghi.")
        }
        // Xóa các sản phẩm thuộc đơn hàng
        await ProductOrder.destroy({
            where: {
                order_id: orderDB.id
            },
            transaction
        });

        await orderDB.destroy({ transaction });
        await transaction.commit();
        
        await emitOrdersUpdated(orderDB); // danh sách đơn hàng
    } catch (error) {
        await transaction.rollback()
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);  
    }
}

// Lấy danh sách đơn hàng giao nhận ở trạng thái pending_approval (Chờ phê duyệt)
const getListExchangeOrderWithPendingApproval = async(queryOptions) => {
    try {
        const { searchTerm } = queryOptions;
        const page = Number(queryOptions.page) || 1; 
        const limit = Number(queryOptions.limit) || 10;

        const offset = (page - 1) * limit;  
        const whereClause = { delivery_status:  'pending_approval' };
        if(searchTerm){
            whereClause[Op.or] = [
                { delivery_order_code: { [Op.iLike]: `%${searchTerm}%` }},
            ]
        };
        const { count, rows: exchangeOrdersBD } = await DeliveryOrder.findAndCountAll({
            where: whereClause,
            limit,
            offset,
            include: [
                {
                    model: Order,
                    as: 'DeliveryOrderInfo',
                    include: [{ model: ProductOrder, as: 'OrderProducts' }]
                },
                {
                    model: DeliveryPerson,
                    as: 'DeliveryPerson'
                },
                {
                    model: Recipient,
                    as: 'Recipient'
                },
                {
                    model: User,
                    as: 'DeliveryCreatedByUser'
                }
            ],
            order: [[ 'created_at', 'DESC']],
            distinct: true
        })
        const totalPages = Math.ceil(count/limit);
        const exchangeOrders = exchangeOrdersBD.map((exchangeOrder) => {
            const newExchangeOrder = exchangeOrder.toJSON();
            return {
                id: newExchangeOrder.id,
                deliveryOrderCode: newExchangeOrder.delivery_order_code,
                deliveryOrderName: newExchangeOrder.delivery_order_code.split("-")[1],
                order: {
                    id: newExchangeOrder.DeliveryOrderInfo.id,
                    code: newExchangeOrder.DeliveryOrderInfo.code,
                    name: newExchangeOrder.DeliveryOrderInfo.name,
                    productQuantity: newExchangeOrder.DeliveryOrderInfo.product_quantity,
                    process: newExchangeOrder.DeliveryOrderInfo.process,
                    status: newExchangeOrder.DeliveryOrderInfo.status,
                    createdBy: newExchangeOrder.DeliveryOrderInfo.created_by,
                    isOrderShippingCreated: newExchangeOrder.DeliveryOrderInfo.is_order_shipping_created,
                    products: (newExchangeOrder.DeliveryOrderInfo.OrderProducts ?? [])
                        .filter((el) => el.order_id === newExchangeOrder.DeliveryOrderInfo.id)
                        .map((product) => {
                            return{
                                id: product.id,
                                name: product.name,
                                skuCode: product.sku_code,
                                quantity: product.quantity,
                                description: product.description,
                                isChecked: product.is_checked,
                                createdAt: product.created_at,
                                updatedAt: product.updated_at,
                            }
                        }),
                },
                deliveryPerson: {
                    id: newExchangeOrder.DeliveryPerson.id,
                    fullName: newExchangeOrder.DeliveryPerson.full_name,
                    phone: newExchangeOrder.DeliveryPerson.phone,
                    vehicleType: newExchangeOrder.DeliveryPerson.vehicle_type,
                    licensePlate: newExchangeOrder.DeliveryPerson.license_plate,
                },
                recipient: {
                    id: newExchangeOrder.Recipient.id,
                    fullName: newExchangeOrder.Recipient.full_name,
                    phone: newExchangeOrder.Recipient.phone,
                    email: newExchangeOrder.Recipient.email ?? null,
                    address: newExchangeOrder.Recipient.address
                },
                deliveryDate: newExchangeOrder.delivery_date,
                deliveryStatus: newExchangeOrder.delivery_status,
                shippingFee: newExchangeOrder.shipping_fee,
                shippingCarrier: newExchangeOrder.shipping_carrier,
                address: newExchangeOrder.address,
                createdAt: newExchangeOrder.created_at,
                updatedAt: newExchangeOrder.updated_at
            }
        });
        return {
            data: exchangeOrders,
            totalPages,
            currentPage: page,
            total: count
        }
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Đã có lỗi xảy ra: " + error.message)
    }
}

// Lấy danh sách đơn hàng giao nhận
const getListExchangeOrders = async(id, queryOptions) => {
    try {
        const { searchTerm, status } = queryOptions;
        const page = Number(queryOptions.page) || 1; 
        const limit = Number(queryOptions.limit) || 10;

        const offset = (page - 1) * limit;  
        const whereClause = { is_actived: true, created_by: id };
        if(status && status !== 'all'){
            whereClause.delivery_status = status;
        }
        if(searchTerm){
            whereClause[Op.or] = [
                { delivery_order_code: { [Op.iLike]: `%${searchTerm}%` }},
            ]
        };
        const { count, rows: exchangeOrdersBD } = await DeliveryOrder.findAndCountAll({
            where: whereClause,
            limit,
            offset,
            include: [
                {
                    model: Order,
                    as: 'DeliveryOrderInfo',
                    include: [{ model: ProductOrder, as: 'OrderProducts' }]
                },
                {
                    model: DeliveryPerson,
                    as: 'DeliveryPerson'
                },
                {
                    model: Recipient,
                    as: 'Recipient'
                },
                {
                    model: User,
                    as: 'DeliveryCreatedByUser'
                }
            ],
            order: [[ 'created_at', 'DESC']],
            distinct: true
        })
        const totalPages = Math.ceil(count/limit);
        const exchangeOrders = exchangeOrdersBD.map((exchangeOrder) => {
            const newExchangeOrder = exchangeOrder.toJSON();
            return {
                id: newExchangeOrder.id,
                deliveryOrderCode: newExchangeOrder.delivery_order_code,
                deliveryOrderName: newExchangeOrder.delivery_order_code.split("-")[1],
                order: {
                    id: newExchangeOrder.DeliveryOrderInfo.id,
                    code: newExchangeOrder.DeliveryOrderInfo.code,
                    name: newExchangeOrder.DeliveryOrderInfo.name,
                    productQuantity: newExchangeOrder.DeliveryOrderInfo.product_quantity,
                    process: newExchangeOrder.DeliveryOrderInfo.process,
                    status: newExchangeOrder.DeliveryOrderInfo.status,
                    createdBy: newExchangeOrder.DeliveryOrderInfo.created_by,
                    isOrderShippingCreated: newExchangeOrder.DeliveryOrderInfo.is_order_shipping_created,
                    products: (newExchangeOrder.DeliveryOrderInfo.OrderProducts ?? [])
                        .filter((el) => el.order_id === newExchangeOrder.DeliveryOrderInfo.id)
                        .map((product) => {
                            return{
                                id: product.id,
                                name: product.name,
                                skuCode: product.sku_code,
                                quantity: product.quantity,
                                description: product.description,
                                isChecked: product.is_checked,
                                createdAt: product.created_at,
                                updatedAt: product.updated_at,
                            }
                        }),
                },
                deliveryPerson: {
                    id: newExchangeOrder.DeliveryPerson.id,
                    fullName: newExchangeOrder.DeliveryPerson.full_name,
                    phone: newExchangeOrder.DeliveryPerson.phone,
                    vehicleType: newExchangeOrder.DeliveryPerson.vehicle_type,
                    licensePlate: newExchangeOrder.DeliveryPerson.license_plate,
                },
                recipient: {
                    id: newExchangeOrder.Recipient.id,
                    fullName: newExchangeOrder.Recipient.full_name,
                    phone: newExchangeOrder.Recipient.phone,
                    email: newExchangeOrder.Recipient.email ?? null,
                    address: newExchangeOrder.Recipient.address
                },
                deliveryDate: newExchangeOrder.delivery_date,
                deliveryStatus: newExchangeOrder.delivery_status,
                shippingFee: newExchangeOrder.shipping_fee,
                shippingCarrier: newExchangeOrder.shipping_carrier,
                address: newExchangeOrder.address,
                createdAt: newExchangeOrder.created_at,
                updatedAt: newExchangeOrder.updated_at
            }
        });
        return {
            data: exchangeOrders,
            totalPages,
            currentPage: page,
            total: count
        }
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Đã có lỗi xảy ra: " + error.message)
    }
}

// Lấy danh sách đơn hàng giao nhận chờ tiếp nhận
const getListExchangeOrdersReceived = async(queryOptions) => {
    try {
        const { page, limit, searchTerm } = queryOptions;
        const offset = (page - 1) * limit;  
        const whereClause = { delivery_status: "manager_approved" };
        // if(status && status !== 'all'){
        //     whereClause.delivery_status = status;
        // }
        if(searchTerm){
            whereClause[Op.or] = [
                { delivery_order_code: { [Op.iLike]: `%${searchTerm}%` }},
            ]
        };
        const { count, rows: exchangeOrdersBD } = await DeliveryOrder.findAndCountAll({
            where: whereClause,
            limit,
            offset,
            include: [
                {
                    model: Order,
                    as: 'DeliveryOrderInfo',
                    include: [{ model: ProductOrder, as: 'OrderProducts' }]
                },
                {
                    model: DeliveryPerson,
                    as: 'DeliveryPerson'
                },
                {
                    model: Recipient,
                    as: 'Recipient'
                },
                {
                    model: User,
                    as: 'DeliveryCreatedByUser'
                }
            ],
            order: [[ 'created_at', 'DESC']],
            distinct: true
        })
        const totalPages = Math.ceil(count/limit);
        const exchangeOrders = exchangeOrdersBD.map((exchangeOrder) => {
            const newExchangeOrder = exchangeOrder.toJSON();
            return {
                id: newExchangeOrder.id,
                deliveryOrderCode: newExchangeOrder.delivery_order_code,
                deliveryOrderName: newExchangeOrder.delivery_order_code.split("-")[1],
                createdBy: newExchangeOrder.created_by,
                assignedTo: newExchangeOrder.assigned_to,
                approvedBy: newExchangeOrder.approved_by,
                order: {
                    id: newExchangeOrder.DeliveryOrderInfo.id,
                    code: newExchangeOrder.DeliveryOrderInfo.code,
                    name: newExchangeOrder.DeliveryOrderInfo.name,
                    productQuantity: newExchangeOrder.DeliveryOrderInfo.product_quantity,
                    process: newExchangeOrder.DeliveryOrderInfo.process,
                    status: newExchangeOrder.DeliveryOrderInfo.status,
                    createdBy: newExchangeOrder.DeliveryOrderInfo.created_by,
                    isOrderShippingCreated: newExchangeOrder.DeliveryOrderInfo.is_order_shipping_created,
                    products: (newExchangeOrder.DeliveryOrderInfo.OrderProducts ?? [])
                        .filter((el) => el.order_id === newExchangeOrder.DeliveryOrderInfo.id)
                        .map((product) => {
                            return{
                                id: product.id,
                                name: product.name,
                                skuCode: product.sku_code,
                                quantity: product.quantity,
                                description: product.description,
                                isChecked: product.is_checked,
                                createdAt: product.created_at,
                                updatedAt: product.updated_at,
                            }
                        }),
                },
                deliveryPerson: {
                    id: newExchangeOrder.DeliveryPerson.id,
                    fullName: newExchangeOrder.DeliveryPerson.full_name,
                    phone: newExchangeOrder.DeliveryPerson.phone,
                    vehicleType: newExchangeOrder.DeliveryPerson.vehicle_type,
                    licensePlate: newExchangeOrder.DeliveryPerson.license_plate,
                },
                recipient: {
                    id: newExchangeOrder.Recipient.id,
                    fullName: newExchangeOrder.Recipient.full_name,
                    phone: newExchangeOrder.Recipient.phone,
                    email: newExchangeOrder.Recipient.email ?? null,
                    address: newExchangeOrder.Recipient.address
                },
                deliveryDate: newExchangeOrder.delivery_date,
                deliveryStatus: newExchangeOrder.delivery_status,
                shippingFee: newExchangeOrder.shipping_fee,
                shippingCarrier: newExchangeOrder.shipping_carrier,
                address: newExchangeOrder.address,
                createdAt: newExchangeOrder.created_at,
                updatedAt: newExchangeOrder.updated_at
            }
        });
        return {
            data: exchangeOrders,
            totalPages,
            currentPage: page,
            total: count
        }
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Đã có lỗi xảy ra: " + error.message)
    }
}

// Lấy danh sách đơn hàng giao nhận chờ lấy hàng
const getListExchangeOrdersWithAwaitingPickup= async(queryOptions) => {
    try {
        const { page, limit, searchTerm } = queryOptions;
        const offset = (page - 1) * limit;  
        const orderStatuses = ['awaiting_pickup', 'picked_up', 'out_for_delivery', 'delivered', 'delivery_failed'];
        const whereClause = { delivery_status: { [Op.in]: orderStatuses } };
        // if(status && status !== 'all'){
        //     whereClause.delivery_status = status;
        // }
        if(searchTerm){
            whereClause[Op.or] = [
                { delivery_order_code: { [Op.iLike]: `%${searchTerm}%` }},
            ]
        };
        const { count, rows: exchangeOrdersBD } = await DeliveryOrder.findAndCountAll({
            where: whereClause,
            limit,
            offset,
            include: [
                {
                    model: Order,
                    as: 'DeliveryOrderInfo',
                    include: [{ model: ProductOrder, as: 'OrderProducts' }]
                },
                {
                    model: DeliveryPerson,
                    as: 'DeliveryPerson'
                },
                {
                    model: Recipient,
                    as: 'Recipient'
                },
                {
                    model: User,
                    as: 'DeliveryCreatedByUser'
                }
            ],
            order: [[ 'created_at', 'DESC']],
            distinct: true
        })
        const totalPages = Math.ceil(count/limit);
        const exchangeOrders = exchangeOrdersBD.map((exchangeOrder) => {
            const newExchangeOrder = exchangeOrder.toJSON();
            return {
                id: newExchangeOrder.id,
                deliveryOrderCode: newExchangeOrder.delivery_order_code,
                deliveryOrderName: newExchangeOrder.delivery_order_code.split("-")[1],
                createdBy: newExchangeOrder.created_by,
                assignedTo: newExchangeOrder.assigned_to,
                approvedBy: newExchangeOrder.approved_by,
                order: {
                    id: newExchangeOrder.DeliveryOrderInfo.id,
                    code: newExchangeOrder.DeliveryOrderInfo.code,
                    name: newExchangeOrder.DeliveryOrderInfo.name,
                    productQuantity: newExchangeOrder.DeliveryOrderInfo.product_quantity,
                    process: newExchangeOrder.DeliveryOrderInfo.process,
                    status: newExchangeOrder.DeliveryOrderInfo.status,
                    createdBy: newExchangeOrder.DeliveryOrderInfo.created_by,
                    isOrderShippingCreated: newExchangeOrder.DeliveryOrderInfo.is_order_shipping_created,
                    products: (newExchangeOrder.DeliveryOrderInfo.OrderProducts ?? [])
                        .filter((el) => el.order_id === newExchangeOrder.DeliveryOrderInfo.id)
                        .map((product) => {
                            return{
                                id: product.id,
                                name: product.name,
                                skuCode: product.sku_code,
                                quantity: product.quantity,
                                description: product.description,
                                isChecked: product.is_checked,
                                createdAt: product.created_at,
                                updatedAt: product.updated_at,
                            }
                        }),
                },
                deliveryPerson: {
                    id: newExchangeOrder.DeliveryPerson.id,
                    fullName: newExchangeOrder.DeliveryPerson.full_name,
                    phone: newExchangeOrder.DeliveryPerson.phone,
                    vehicleType: newExchangeOrder.DeliveryPerson.vehicle_type,
                    licensePlate: newExchangeOrder.DeliveryPerson.license_plate,
                },
                recipient: {
                    id: newExchangeOrder.Recipient.id,
                    fullName: newExchangeOrder.Recipient.full_name,
                    phone: newExchangeOrder.Recipient.phone,
                    email: newExchangeOrder.Recipient.email ?? null,
                    address: newExchangeOrder.Recipient.address
                },
                deliveryDate: newExchangeOrder.delivery_date,
                deliveryStatus: newExchangeOrder.delivery_status,
                shippingFee: newExchangeOrder.shipping_fee,
                shippingCarrier: newExchangeOrder.shipping_carrier,
                address: newExchangeOrder.address,
                createdAt: newExchangeOrder.created_at,
                updatedAt: newExchangeOrder.updated_at
            }
        });
        return {
            data: exchangeOrders,
            totalPages,
            currentPage: page,
            total: count
        }
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Đã có lỗi xảy ra: " + error.message)
    }
}

// duyệt đơn gioa nhận bởi quản lý
const approvedExchangeOrderByManager = async(id, body) => {
    try {
        const exchangeOrder = await DeliveryOrder.findByPk(id);
        exchangeOrder.delivery_status = body.status,
        exchangeOrder.approved_by = body.approvedBy,
        exchangeOrder.approved_date = body.approvedDate
        exchangeOrder.is_approved = true
        await exchangeOrder.save();
        await emitOrdersUpdatedForDashboard()        
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);  
    }
}

// tiếp nhận đơn hàng bởi nhân viên giao
const receivedOrderByExchangeEmployee = async(orderId, payload) => {
    try {
        const orderDB = await DeliveryOrder.findByPk(orderId);
        if(!orderDB) {
            throw new ApiError(StatusCodes.NOT_FOUND, "Không tồn tại bản ghi nào.")
        }
        if(orderDB.assigned_to){
            if(orderDB.assigned_to === payload.userId){
                throw new ApiError(StatusCodes.BAD_REQUEST, "Đơn hàng này đã được chính bạn tiếp nhận.")
            } else{
                const userDB = await User.findByPk(orderDB.assigned_to)
                throw new ApiError(StatusCodes.BAD_REQUEST, `Đơn hàng này đã được nhân viên ${userDB.full_name} tiếp nhận.`)                
            }
        }
        if(!orderDB.assigned_to){
            orderDB.assigned_to = payload.userId
            orderDB.delivery_status = payload.status
            await orderDB.save()
        }

    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);  
    }
}


/**
 * Cập nhật trạng thái giao hàng theo từng bước khi NV tick vòng tròn.
 * Luồng 4 bước trên UI:
 *   1. Tạo đơn giao hàng          (đã có sẵn khi tạo đơn: pending_approval/manager_approved/awaiting_pickup)
 *   2. Tài xế đến lấy hàng         -> picked_up
 *   3. Tài xế trên đường giao hàng -> out_for_delivery
 *   4. Theo nút bấm:
 *        - Thành công -> delivered       (Tài xế giao hoàn thành)
 *        - Thất bại   -> delivery_failed  (Tài xế giao thất bại)
 *
 * @param {string} deliveryOrderId - id đơn giao hàng (DeliveryOrder)
 * @param {('success'|'failed')} [result] - chỉ cần ở bước 4 (theo nút Thành công/Thất bại)
 */
const DELIVERY_FINAL_STATUSES = ['delivered', 'delivery_failed', 'cancelled', 'rejected', 'manager_rejected'];

const updateDeliveryStatusByStep = async (deliveryOrderId, result) => {
    const transaction = await db.sequelize.transaction();
    try {
        const deliveryOrder = await DeliveryOrder.findByPk(deliveryOrderId, {
            transaction,
            lock: transaction.LOCK.UPDATE,
        });
        if (!deliveryOrder) {
            throw new ApiError(StatusCodes.NOT_FOUND, 'Không tồn tại đơn giao hàng.');
        }

        const current = deliveryOrder.delivery_status;

        // Đơn đã kết thúc thì không cho cập nhật thêm
        if (DELIVERY_FINAL_STATUSES.includes(current)) {
            throw new ApiError(
                StatusCodes.BAD_REQUEST,
                'Đơn giao hàng đã kết thúc, không thể cập nhật thêm.'
            );
        }

        // Xác định trạng thái kế tiếp theo bước hiện tại
        let next;
        switch (current) {
            // Bước 1 -> Bước 2
            case 'pending_approval':
            case 'manager_approved':
            case 'awaiting_pickup':
                next = 'picked_up'; // Tài xế đến lấy hàng
                break;
            // Bước 2 -> Bước 3
            case 'picked_up':
                next = 'out_for_delivery'; // Tài xế trên đường giao hàng
                break;
            // Bước 3 -> Bước 4 (theo nút bấm)
            case 'out_for_delivery':
                if (result === 'success') {
                    next = 'delivered'; // Tài xế giao hoàn thành
                } else if (result === 'failed') {
                    next = 'delivery_failed'; // Tài xế giao thất bại
                } else {
                    throw new ApiError(
                        StatusCodes.BAD_REQUEST,
                        "Bước cuối cần chọn kết quả 'success' (Thành công) hoặc 'failed' (Thất bại)."
                    );
                }
                break;
            default:
                throw new ApiError(
                    StatusCodes.BAD_REQUEST,
                    'Trạng thái hiện tại không hợp lệ để cập nhật.'
                );
        }

        deliveryOrder.delivery_status = next;
        // Ghi nhận thời điểm giao thành công
        if (next === 'delivered') {
            deliveryOrder.actual_delivery_date = new Date();
        }
        await deliveryOrder.save({ transaction });
        await transaction.commit();

        await emitExchangeOrdersUpdated(deliveryOrder); // danh sách đơn hàng giao nhận
        return deliveryOrder;
    } catch (error) {
        await transaction.rollback();
        if (error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);
    }
};

// từ chối đơn bởi quản lý
const rejectedByManager = async(id, body) => {
    try {
        const { approvedBy, reasonRejected, rejectedDate, status, type } = body;
        if(type === orderTypes.PRODUCTION_ORDER){
            const order = await Order.findByPk(id);
            if (!order) throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy đơn hàng.');
            order.status = status,
            order.approved_by = approvedBy,
            order.is_rejected = true
            order.rejected_date = rejectedDate
            order.reason_rejected = reasonRejected;
            await order.save()      
            await emitOrdersUpdated(order); // danh sách đơn hàng      
        }
        // if(type === orderTypes.EXCHANGE_ORDER){

        // }

        await emitOrdersUpdatedForDashboard()
        await emitProductionOrderInRoleManager();
    } catch (error) {
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);  
    }
}

// Lưu trữ đơn hàng
const archivedOrder = async(id, body) => {
    const transaction = await db.sequelize.transaction();
    try {
        const { archivedBy, archivedDate, archivedReason, type } = body;
        const orderDB = await Order.findByPk(id, { transaction });
        if(!orderDB) throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy đơn hàng.');
        await ArchiveOrder.create({
            order_id: orderDB.id,
            archived_date: archivedDate,
            archived_by: archivedBy,
            archived_reason: archivedReason,
            type
        }, { transaction })
        orderDB.is_archived = true;
        await orderDB.save({ transaction })

        await transaction.commit();

        await emitOrdersUpdated()
        await emitProductionOrderInRoleManager();
    } catch (error) {
        await transaction.rollback();
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Đã có lỗi xảy ra: " + error.message)
    }
}

// Duyệt hủy đơn hàng
const cancelledOrder = async(id, body) => {
    const transaction = await db.sequelize.transaction();
    try {
        const { cancelledBy, cancelledDate, cancelledReason, type } = body;
        const orderDB = await Order.findByPk(id, { transaction });
        if(!orderDB) throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy đơn hàng.');
        if(type === orderStatus.PENDING_MANAGER_APPROVAL){
            orderDB.cancelled_reason = cancelledReason,
            orderDB.cancelled_by = cancelledBy,
            orderDB.cancelled_date = cancelledDate,
            orderDB.status = "cancelled"
            await orderDB.save({ transaction });
        }

        if(type === orderStatus.MANAGER_APPROVED){
            await CancellationTicket.create({
                order_id: orderDB.id,
                created_by: cancelledBy,
                created_date: cancelledDate
            }, { transaction })
            orderDB.cancelled_reason = cancelledReason
            await orderDB.save({ transaction });
        }

        await transaction.commit();

        await emitOrdersUpdated()
    } catch (error) {
        await transaction.rollback();
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, "Đã có lỗi xảy ra: " + error.message)  
    }
}

// Lấy danh sách phiếu yêu cầu huỷ đơn (phân trang) theo trạng thái pending_approval & approved
const getListCancellationTickets = async(queryOptions = {}) => {
    try {
        const page = Number(queryOptions.page) || 1;
        const limit = Number(queryOptions.limit) || 10;
        const offset = (page - 1) * limit;

        // Cho phép lọc theo 1 status cụ thể, mặc định lấy cả 2 trạng thái
        const status = queryOptions.status
            ? [queryOptions.status]
            : ['pending_approval', 'approved'];

        const { count, rows } = await CancellationTicket.findAndCountAll({
            where: { status: { [Op.in]: status } },
            include: [
                {
                    model: Order,
                    as: 'CancellationOrder',
                    include: [
                        { model: ProductOrder, as: 'OrderProducts' },
                        { model: User, as: 'OrderCreatedByUser' }
                    ]
                },
                { model: User, as: 'CancellationCreatedByUser' },
                { model: User, as: 'CancellationApprovedByUser' }
            ],
            limit,
            offset,
            order: [['created_at', 'DESC']],
            distinct: true
        });

        const totalPages = Math.ceil(count / limit);

        const data = rows.map((row) => {
            const ticket = row.toJSON();
            return {
                id: ticket.id,
                orderId: ticket.order_id,
                status: ticket.status,
                createdDate: ticket.created_date,
                approvedDate: ticket.approved_date,
                createdBy: ticket.CancellationCreatedByUser ? {
                    id: ticket.CancellationCreatedByUser.id,
                    fullName: ticket.CancellationCreatedByUser.full_name,
                    role: ticket.CancellationCreatedByUser.role
                } : null,
                approvedBy: ticket.CancellationApprovedByUser ? {
                    id: ticket.CancellationApprovedByUser.id,
                    fullName: ticket.CancellationApprovedByUser.full_name,
                    role: ticket.CancellationApprovedByUser.role
                } : null,
                order: ticket.CancellationOrder
                    ? mapDataProductionOrder(ticket.CancellationOrder)
                    : null,
                createdAt: ticket.created_at,
                updatedAt: ticket.updated_at
            };
        });

        return {
            data,
            totalPages,
            currentPage: page,
            total: count
        };
    } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);
    }
}

// Duyệt hủy đơn hàng bởi quản lý khi đơn hàng ở trạng thái đã duyệt
const approvedCancellationTicketsByManager = async(id, cancellationTicketBody) => {
    const transaction = await db.sequelize.transaction();
    try {
        const { approvedBy, approvedDate } = cancellationTicketBody;
        const cancellationTicketDB = await CancellationTicket.findByPk(id, { transaction });
        if(!cancellationTicketDB) {
            throw new ApiError(StatusCodes.NOT_FOUND, "Không tồn tại bản ghi nào.")
        }
        const orderDB = await Order.findByPk(cancellationTicketDB.order_id, { transaction });
        if(!orderDB) {
            throw new ApiError(StatusCodes.NOT_FOUND, "Không tồn tại đơn hàng tương ứng.")
        }
        cancellationTicketDB.status = "approved";
        cancellationTicketDB.approved_by = approvedBy;
        cancellationTicketDB.approved_date = approvedDate;

        orderDB.status = "cancelled";

        await cancellationTicketDB.save({ transaction });
        await orderDB.save({ transaction });

        await transaction.commit();
        await emitOrdersUpdated(orderDB);
        await emitServices.emitCancellationTicketUpdated(cancellationTicketDB)
    } catch (error) {
        await transaction.rollback();
        if(error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);
    }
}

// Lấy danh sách đơn lưu trữ ở role nhân viên tạo đơn
const getArchiveOrderInRoleSaleEmployee = async(queryOptions = {}) => {
    try {
        const page = Number(queryOptions.page) || 1;
        const limit = Number(queryOptions.limit) || 10;
        const offset = (page - 1) * limit;
        const whereClause = { };
        if(queryOptions.searchTerm){
            whereClause[Op.or] = [
                { code: { [Op.iLike]: `%${queryOptions.searchTerm}%` }},
                { name: { [Op.iLike]: `%${queryOptions.searchTerm}%` }}
            ]
        };

        const { count, rows: archiveOrdersDB } = await ArchiveOrder.findAndCountAll({
            include: [
                {
                    model: Order,
                    as: 'ArchivedOrder',
                    where: whereClause
                },
                { model: User, as: 'ArchivedByUser' },
            ],
            limit,
            offset,
            order: [['created_at', 'DESC']],
            distinct: true
        })

        const totalPages = Math.ceil(count / limit);
        const data = archiveOrdersDB.map((archiveOrderDB) => {
            const newArchiveOrder = archiveOrderDB.toJSON();
            return {
                id: newArchiveOrder.id,
                order: newArchiveOrder.ArchivedOrder ? {
                    code: newArchiveOrder.ArchivedOrder.code,
                    name: newArchiveOrder.ArchivedOrder.name,
                    productQuantity: newArchiveOrder.ArchivedOrder.product_quantity
                } : null,
                archivedDate: newArchiveOrder.archived_date,
                archiveBy: newArchiveOrder.ArchivedByUser ? {
                    fullName: newArchiveOrder.ArchivedByUser.full_name,
                    role: newArchiveOrder.ArchivedByUser.role
                } : null,
                archivedReason: newArchiveOrder.archived_reason,
                note: newArchiveOrder.note,
                type: newArchiveOrder.type,
                status: newArchiveOrder.status,
                createdAt: newArchiveOrder.created_at,
                updatedAt: newArchiveOrder.updated_at
            }
        })
        return {
            data,
            totalPages,
            currentPage: page,
            total: count
        };
    } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Đã có lỗi xảy ra: ' + error.message);  
    }
}
module.exports = {
    getNewOrderCode,
    createOrderWithProduct,
    getListOrderWithProduct,
    getListOrdersForProductionEmployee,
    getOrdersForProductionEmployeeByStatus,
    emitProductionOrdersUpdated,
    getDetailOrderWithProduct,
    updateProductChecked,
    updateStatusForOrderCompleted,
    sendApprovalForOrderCompleted,
    getAllOrders,
    approvedByAppEmployee,
    sendApprovalOrderToManager,
    getAllOrdersWithStatusPendingManagerApproval,
    getAllOrdersPaginatedWithStatusPendingManagerApproval,
    approvedByManager,
    updateOrderWithProduct,
    createOrderShipping,
    getListReceivedOrder,
    receivedOrderByProEmployee,
    deleteOrder,
    getListExchangeOrderWithPendingApproval,
    getListExchangeOrders,
    getListOrdersWithStatus,
    approvedExchangeOrderByManager,
    getListExchangeOrdersReceived,
    receivedOrderByExchangeEmployee,
    getListExchangeOrdersWithAwaitingPickup,
    updateDeliveryStatusByStep,
    getListExchangeOrdersWithStatus,
    getListOrdersForDashboard,
    getTotalOrdersAndExchangeOrdersForDashboard,
    rejectedByManager,
    archivedOrder,
    cancelledOrder,
    getListCancellationTickets,
    approvedCancellationTicketsByManager,
    getArchiveOrderInRoleSaleEmployee
}
