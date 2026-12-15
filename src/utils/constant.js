// src/util/constant.js
const orderTypes = {
    PRODUCTION_ORDER: 'production-order',
    EXCHANGE_ORDER: 'exchange-order'
}

const orderStatus = {
    PENDING_MANAGER_APPROVAL: 'pending_manager_approval',
    MANAGER_APPROVED: 'manager_approved',
}

module.exports = {
    orderTypes,
    orderStatus
}