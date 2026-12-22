// src/routes/product.route.js
const express = require('express');
const { protect, authorize } = require('../middlewares/auth');
const productController = require('../controllers/product.controller');
const productValidation = require('../validations/production.validation');
const baseValidation = require('../validations/base.validation');
const validate = require('../middlewares/validate');

const router = express.Router();

// Tạo tài khoản
router.post('/product-created', validate(productValidation.createProduct), productController.createProduct)

// Lấy ra danh sách + search tài khoản
router.get('/list-products', validate(baseValidation.queryOptions), productController.getListProducts)

// Lấy toàn bộ sản phẩm (không phân trang)
router.get('/all-list-products', productController.handleGetAllProducts)

// Xóa sản phẩm
router.delete('/product-deleted/:id', validate(baseValidation.queryOption), productController.handleDeleteProduct)

// Cập nhật sản phẩm
router.put('/product-updated/:id', validate(productValidation.updateProduct), productController.handleUpdateProduct)

// Thêm mới danh mục
router.post(
    '/category-created',
    validate(productValidation.createCategory),
    productController.handleCreateCategory
)
module.exports = router;