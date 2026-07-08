import type { Session } from "@shopify/shopify-api";
import prisma from "../db.server";
import { encrypt } from "../utils/encryption.server";

export async function ensureShop(session: Session) {
  const shopifyDomain = session.shop;
  if (!session.accessToken) {
    throw new Error(`Missing access token for shop ${shopifyDomain}`);
  }
  const encryptedToken = encrypt(session.accessToken);

  const existing = await prisma.shop.findUnique({
    where: { shopifyDomain },
  });

  if (existing) {
    return prisma.shop.update({
      where: { id: existing.id },
      data: {
        accessToken: encryptedToken,
        scope: session.scope ?? existing.scope,
        uninstalledAt: null,
      },
    });
  }

  return prisma.shop.create({
    data: {
      shopifyDomain,
      accessToken: encryptedToken,
      scope: session.scope ?? null,
    },
  });
}

export async function getActiveShopByDomain(shopifyDomain: string) {
  return prisma.shop.findFirst({
    where: { shopifyDomain, uninstalledAt: null },
  });
}

export async function markShopUninstalled(shopifyDomain: string) {
  await prisma.shop.updateMany({
    where: { shopifyDomain },
    data: { uninstalledAt: new Date() },
  });
}

export async function hardDeleteShopData(shopId: string) {
  await prisma.shop.delete({ where: { id: shopId } });
}
