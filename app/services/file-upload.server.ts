import type { AdminGraphql } from "./draft-order.server";

const STAGED_UPLOAD_MUTATION = `#graphql
  mutation stagedUploadsCreate($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets {
        url
        resourceUrl
        parameters { name value }
      }
      userErrors { field message }
    }
  }
`;

const FILE_CREATE_MUTATION = `#graphql
  mutation fileCreate($files: [FileCreateInput!]!) {
    fileCreate(files: $files) {
      files {
        ... on GenericFile {
          id
          url
        }
        ... on MediaImage {
          id
          image { url }
        }
      }
      userErrors { field message }
    }
  }
`;

export type UploadInput = {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  buffer: Buffer;
};

export async function uploadFileToShopify(
  admin: AdminGraphql,
  file: UploadInput,
): Promise<string> {
  const stagedRes = await admin.graphql(STAGED_UPLOAD_MUTATION, {
    variables: {
      input: [
        {
          filename: file.filename,
          mimeType: file.mimeType,
          resource: "FILE",
          fileSize: String(file.sizeBytes),
          httpMethod: "POST",
        },
      ],
    },
  });

  const stagedJson = await stagedRes.json();
  const target = stagedJson.data?.stagedUploadsCreate?.stagedTargets?.[0];
  const stagedErrors = stagedJson.data?.stagedUploadsCreate?.userErrors ?? [];

  if (!target || stagedErrors.length) {
    throw new Error(
      stagedErrors[0]?.message ?? "Unable to prepare file upload.",
    );
  }

  const formData = new FormData();
  for (const param of target.parameters ?? []) {
    formData.append(param.name, param.value);
  }
  formData.append(
    "file",
    new Blob([new Uint8Array(file.buffer)], { type: file.mimeType }),
    file.filename,
  );

  const uploadRes = await fetch(target.url, { method: "POST", body: formData });
  if (!uploadRes.ok) {
    throw new Error("File upload to Shopify failed.");
  }

  const createRes = await admin.graphql(FILE_CREATE_MUTATION, {
    variables: {
      files: [
        {
          alt: file.filename,
          contentType: file.mimeType.startsWith("image/") ? "IMAGE" : "FILE",
          originalSource: target.resourceUrl,
        },
      ],
    },
  });

  const createJson = await createRes.json();
  const created = createJson.data?.fileCreate?.files?.[0];
  const createErrors = createJson.data?.fileCreate?.userErrors ?? [];

  if (!created || createErrors.length) {
    throw new Error(createErrors[0]?.message ?? "Unable to save file.");
  }

  const url =
    created.url ??
    created.image?.url ??
    target.resourceUrl;

  if (!url) {
    throw new Error("File uploaded but URL was not returned.");
  }

  return url;
}

export function validateUploadFile(
  file: File | { name: string; type: string; size: number },
  rules: { max_file_size_mb?: number; allowed_file_types?: string[] },
): string | null {
  const maxMb = rules.max_file_size_mb ?? 10;
  const maxBytes = maxMb * 1024 * 1024;

  if (file.size > maxBytes) {
    return `File must be ${maxMb}MB or smaller.`;
  }

  const allowed = rules.allowed_file_types?.length
    ? rules.allowed_file_types
    : ["image/jpeg", "image/png", "image/webp", "application/pdf"];

  const mime = file.type || "application/octet-stream";
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const extAllowed = allowed.some((t) => t.replace(".", "") === ext);
  const mimeAllowed = allowed.some(
    (t) => t === mime || t === `image/${ext}` || t === `application/${ext}`,
  );

  if (!mimeAllowed && !extAllowed) {
    return `File type not allowed. Accepted: ${allowed.join(", ")}`;
  }

  return null;
}
