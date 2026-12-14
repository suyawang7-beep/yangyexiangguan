# 给视觉楼的接口 v0.1（候选，未上线）

代码分支 codex/winter-commerce-backend-20261215。隔离环境需 ENABLE_WINTER_COMMERCE=1；默认关闭返回404。全部路径均为本次实际实现的候选路径，正式站尚不能据此调用。

| 方法与路径 | 用途 |
|---|---|
| GET /api/winter/catalog | 已发布商品items，draft不公开 |
| GET /api/winter/shop/offers | 已发布上架信息items、serverTime、Asia/Shanghai时区 |
| POST /api/winter/shop/quote | 已认证用户，offerId、quantity；返回quoteId、totalTenths、productId |
| POST /api/winter/shop/buy | 已认证用户，offerId、quantity、quoteId、requestId；原子购买 |
| GET /api/winter/inventory | 当前认证用户周边数量/首次获得时间，不接受他人ID |
| GET /api/winter/orders | 当前认证用户最近100笔订单快照 |
| GET /api/winter/tickets | 当前认证用户券余额；没有前端造券接口 |
| GET /api/admin/winter/status | 模块是否启用，原管理员Bearer鉴权 |
| GET /api/admin/winter/catalog | 商品/上架draft、published和编辑revision |
| POST /api/admin/winter/products/draft 或 publish | 保存/发布商品；expectedRevision及confirmed必需 |
| POST /api/admin/winter/offers/draft 或 publish | 保存/发布上架配置；同上 |

商品字段：id、name、description、series、rarity、channels（shop/gacha/checkin/special）、assets（front/back/thumb）。当前assets只接受已上传到现有纪念品素材库的哈希WebP URL；为空时placeholder=true，视觉楼渲染有占位标记的图，不编造真实商品图。建议主/背面1200×1200、缩略480×480，透明WebP。

上架字段：id、productId、priceTenths（10=1金币）、stock（总库存）、perUserLimit、enabled、startsAt、endsAt（ISO8601/null）；published价格不受未发布草稿影响。

购买结果：requestId、offerId、productId、quantity、totalTenths、quoteId、product快照、coins（权威金币余额）、inventory、createdAt。以服务器结算结果为准；同一requestId重试返回该笔原结果快照，后续余额如已变化应重新GET原账户资料。

失败：400参数/发布缺项，401未登录，403未认证或管理员权限不足，404未启用/未发布，409过期报价/库存限购/余额/版本冲突。先报价再向用户确认金额；冲突必须重新确认，不能自动换一个requestId重复扣费。丢响应保留原requestId核对，不先播放成功动画。

资源与规则未就绪：gacha/checkin只是商品渠道预留，不代表已实现对应玩法；当前没有券混付、回收、礼盒、补签或冬日奖励接口。美术只能替换UI表现，不能改余额、库存、后台配置或凭据处理。
