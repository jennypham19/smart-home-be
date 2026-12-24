const getPagination = (page, limit) => {
    const currentPage = Number(page) || 1;
    const pageSize = Number(limit) || 10;

    return {
        currentPage,
        limit: pageSize,
        offset: (currentPage - 1) * pageSize
    };
};

module.exports = {
    getPagination
}
