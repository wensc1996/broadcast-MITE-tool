import CryptoJS from 'crypto-js';
 
function generateToken(length: number) {
  return CryptoJS.lib.WordArray.random(length).toString('hex');
}
// 加密函数
function encrypt(text: string, secretKey: string) {
  const iv = CryptoJS.lib.WordArray.random(8);; // 初始化向量
  console.log({
    'key':secretKey,
    'iv': iv.toString(CryptoJS.enc.Hex)
  })
  const enStr = CryptoJS.AES.encrypt(text, CryptoJS.enc.Utf8.parse(secretKey), { 
      iv: CryptoJS.enc.Utf8.parse(iv), 
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7
  }).toString();
  return  iv.toString(CryptoJS.enc.Hex)+":"+enStr
}

export {
  encrypt,
  generateToken
}