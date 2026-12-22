const Joi = require('joi');

const createProduct = {
    body: Joi.object().keys({
        skuCode: Joi.string().required().messages({
            'string.empty': "Mã SKU không được để trống",
            'any.required': "Mã SKU là trường bắt buộc"           
        }),
        name: Joi.string().required().messages({
            'string.empty': "Tên sản phẩm không được để trống",
            'any.required': "Tên sản phẩm là trường bắt buộc"
        }),
        brand: Joi.string().required().messages({
            'string.empty': "Thương hiệu không được để trống",
            'any.required': "Thương hiệu là trường bắt buộc"
        }),
        amount: Joi.number().integer().required().messages({
            'string.empty': "Số lượng không được để trống",
            'any.required': "Số lượng là trường bắt buộc"
        }),
        category: Joi.string().required().messages({
            'string.empty': "Danh mục không được để trống",
            'any.required': "Danh mục là trường bắt buộc"    
        }),
        status: Joi.string().required()
    })
}

const updateProduct = {
    params: Joi.object().keys({
        id: Joi.string().required()
    }),
    body: Joi.object().keys({
        skuCode: Joi.string().required(),
        name: Joi.string().required(),
        brand: Joi.string().required(),
        amount: Joi.number().integer().required(),
        category: Joi.string().required(),
        status: Joi.string().required()   
    })
}

const createCategory = {
    body: Joi.object().keys({
        name: Joi.string().required().messages({
            'string.empty': "Tên danh mục không được để trống",
            'any.required': "Tên danh mục là trường bắt buộc"
        }),
        parentId: Joi.string().optional().allow('', null),
        color: Joi.string().optional(),
        icon: Joi.string().optional(),
        description: Joi.string().optional().allow('', null)
    })
}

module.exports = {
    createProduct,
    updateProduct,
    createCategory
}