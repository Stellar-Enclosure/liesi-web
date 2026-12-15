# liesi-web · 列肆运营工作台前端

> **星垣 · 天市经营域（`tianshi`）**
> 列肆（`liesi`）C 端营销活动、兑换码批次与老带新裂变运营管理微前端应用。

## 核心能力

- **营销活动管理（`/campaigns`）**：配置拉新礼包、学术认证活动与限时促销规则、有效期与预算上限。
- **兑换码与口令码批次（`/redeem-batches`）**：批量生成一码一兑激活码或公开限量口令码，绑定赠送的帛度会员套餐天数与永久 AI 积分，实时追踪核销进度与明细。
- **邀请裂变与发奖记录（`/referrals`）**：监控老带新邀请绑定、设备去重校验与双边奖励履约流水。
- **微前端与天枢多语言融合**：基于 React 19 + TypeScript + Ant Design + `@stellar-enclosure/stellar-enclosure-web-shared`，接入星垣 Portal 工作台与天枢（`tianshu`）多语言能力（`zh-CN` / `en-US`）。

## 本地开发与验证

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```
