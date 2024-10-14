axios.defaults.withCredentials = true;
import { ElMessage } from "element-plus";
/**
 * 获取房间信息
 * @param roomNumber 房间号
 */
export const getRoomInfoApi = function (roomNumber: string) {
  return axios
    .get(process.env.NODE_ENV === 'development' ? `/dy/${roomNumber}` : `https://live.douyin.com/${roomNumber}`)// https://live.douyin.com
    .then((res: any) => {
      let html = res.data;
      // const matchRes = html.match(
      //   /<script\snonce=\"\S+?\"\s>self\.__pace_f\.push\(\[1,\"c:\[\\\"\$\\\",\\\"\$L\d?\\\",null,([\s\S]+?)\]\\n\"\]\)<\/script>/
      // );
      const matchRes = html.match(
        /<script\snonce="\S+?"\s>self\.__pace_f\.push\(\[1,"[a-z]?:\[\\"\$\\",\\"\$L\d+\\",null,([\s\S]+?)\]\\n"\]\)<\/script>/
      );
      const REGLIST = [
        {
          reg: /\\{1,7}"/g,
          str: '"'
        },
        {
          reg: /"\{/g,
          str: '{'
        },
        {
          reg: /\}"/g,
          str: '}'
        },
        {
          reg: /"\[/g,
          str: '['
        },
        {
          reg: /\]"/g,
          str: ']'
        }
      ];
      if (!matchRes) throw new Error('房间信息获取失败');
      // 获取目标信息编码字符串，替换其中的转义字符
      let json: string = matchRes[1];
      for (const REG of REGLIST) {
        json = json.replace(REG.reg, REG.str);
      }
      // let dict = JSON.parse(decodeURIComponent(matchRes[1]));
      const dict = JSON.parse(json);
      let roomId = dict['state']['roomStore']['roomInfo']['roomId'];
      let roomTitle = dict['state']['roomStore']['roomInfo']['room']['title'];
      let roomUserCount = dict['state']['roomStore']['roomInfo']['room']['user_count_str'];
      let uniqueId = dict['state']['userStore']['odin']['user_unique_id'];
      let avatar = dict['state']['roomStore']['roomInfo']['anchor']['avatar_thumb']['url_list'][0];
      return {
        roomId,
        roomTitle,
        roomUserCount,
        uniqueId,
        avatar
      };
    })
    .catch((err: any) => {
      return err;
    });
};

const prefix = process.env.NODE_ENV === 'development' ? '' : 'https://wensc.cn:7004' //   https://wensc.cn:7004
export function login(param: any) {
  return request(
    "post",
    `${prefix}/mite-broadcast/login`,
    param
  );
}
export function refreshLoginTokenTime(param: any) {
  return request(
    "post",
    `${prefix}/mite-broadcast/refresh-token-time`,
    param
  );
}

export function logoutApi(param: any) {
  return request(
    "post",
    `${prefix}/mite-broadcast/logout`,
    param
  );
}



export function request(method = "post", url = "", data = {}, headers = {}) {
  return new Promise((resolve, reject) => {
    axios({
      method,
      url,
      data,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        ...headers,
      },
    })
      .then((res: any) => {
        if (res.status == 200) {
          resolve(res.data);
        } else {
          resolve(res);
        }
      })
      .catch((e: any) => {
        ElMessage.error("网络错误");
        resolve(e);
      });
  });
}