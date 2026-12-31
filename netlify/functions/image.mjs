const SAFE_DRIVE_ID_PATTERN = /^[a-zA-Z0-9_-]{15,80}$/;

export const handler = async (event) => {
  const id =
    typeof event?.queryStringParameters?.id === 'string'
      ? event.queryStringParameters.id.trim()
      : '';

  if (!SAFE_DRIVE_ID_PATTERN.test(id)) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ error: 'Identificador de imagen inválido.' }),
    };
  }

  const rawSize =
    typeof event?.queryStringParameters?.sz === 'string'
      ? Number(event.queryStringParameters.sz)
      : 1200;
  const size = rawSize <= 320 ? 240 : 1200;

  const targetUrl = `https://lh3.googleusercontent.com/d/${id}=w${size}`;

  try {
    let upstream = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': 'STOK-SUMMA-IGNIS/1.0',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
    });

    let contentType = upstream.headers.get('content-type') ?? '';
    if (!upstream.ok || !contentType.startsWith('image/')) {
      const fallbackUrl = `https://drive.google.com/thumbnail?id=${id}&sz=w${size}`;
      upstream = await fetch(fallbackUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': 'STOK-SUMMA-IGNIS/1.0',
          Accept: 'image/*',
        },
      });
      contentType = upstream.headers.get('content-type') ?? '';
    }

    if (!upstream.ok || !contentType.startsWith('image/')) {
      return {
        statusCode: 404,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ error: 'Imagen no disponible públicamente.' }),
      };
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    return {
      statusCode: 200,
      isBase64Encoded: true,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=3600',
      },
      body: buffer.toString('base64'),
    };
  } catch {
    return {
      statusCode: 502,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ error: 'Error al descargar la imagen.' }),
    };
  }
};
