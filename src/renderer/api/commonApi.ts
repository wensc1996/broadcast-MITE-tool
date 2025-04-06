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

const prefix = process.env.NODE_ENV === 'development' ? '' : 'https://wensc.cn' //   https://wensc.cn:7004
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

export function getGiftListApi(roomId: number){
  return request(
    "get",
    (process.env.NODE_ENV === 'development' ?  '/dy' :  'https://live.douyin.com') + `/webcast/gift/list/?aid=6383&app_name=douyin_web&live_id=1&device_platform=web&language=zh-CN&enter_from=page_refresh&cookie_enabled=true&screen_width=1920&screen_height=1080&browser_language=zh-CN&browser_platform=Win32&browser_name=Chrome&browser_version=130.0.0.0&browser_online=true&engine_name=Blink&engine_version=130.0.0.0&os_name=Windows&os_version=10&cpu_core_num=4&device_memory=8&platform=PC&downlink=10&effective_type=4g&round_trip_time=200&channel=channel_pc_web&webid=&user_agent=Mozilla%2F5.0+%28Windows+NT+10.0%3B+Win64%3B+x64%29+AppleWebKit%2F537.36+%28KHTML%2C+like+Gecko%29+Chrome%2F130.0.0.0+Safari%2F537.36&fp=&did=0&referer=https%3A%2F%2Flive.douyin.com%2F627454899625&target=&device_id=&webcast_sdk_version=2450&room_id=7433645275308477219&to_room_id=7433645275308477219&sec_anchor_id=MS4wLjABAAAALJaAgfSLKozlnTYQjNiJOYZdL-q7AKPwfb9pFH-i6djBckrL8sm9pDLXctlnHSKH&sec_to_user_id=MS4wLjABAAAALJaAgfSLKozlnTYQjNiJOYZdL-q7AKPwfb9pFH-i6djBckrL8sm9pDLXctlnHSKH&gift_scene=1&to_episode_id=0&fetch_giftlist_from=3&msToken=PWf46-Ja3GHFvARBOQCDNgvqihBM_DA09sDNnNzP0iLgxhr3D2RzqwcKZ7MldDHNFQGxxgUUV1tXvC5M7Ovn6FV_9aqURqgrATprmfeJL891WppMHoAb-fWYe7DPEbTta5I0CZh1adVAzpYkkb1gtirD0yQUySnALtLAmdrqQPRH&a_bogus=dvUfhqtEDp%2FjFdKGmOjuSHolPSI%2FNTuy4Bi2bL3uexFSYqMaHmPMdPGyaoqh4kDTL8BhkF37dDlMbxncP9Uk1InkFmpfSpw6ds55nUmogq7gTPihHHfKeUYzKwsNU5sql%2F57i1kI0Ue96fxAwrQ8%2FQ5Jt%2Fue5RuBF1Ofk%2FTcY9sXZzgAg3c3PpSpOhNu0X24`,
  );
}

export function getAudianceListApi(roomId: string){
  return request(
    "get",
    (process.env.NODE_ENV === 'development' ?  '/dy' :  'https://live.douyin.com') + `/webcast/ranklist/audience/?aid=6383&app_name=douyin_web&live_id=1&device_platform=web&language=zh-CN&enter_from=web_live&cookie_enabled=true&screen_width=2560&screen_height=1440&browser_language=zh-CN&browser_platform=Win32&browser_name=Edge&browser_version=135.0.0.0&webcast_sdk_version=2450&room_id=${roomId}&anchor_id=60241003767&sec_anchor_id=MS4wLjABAAAAigD3FYb1hZWuz_rrD1V25V2hlpCkO3NtT7GDMJlwvkI&rank_type=30&msToken=4X6Pf0Jqy-XldJJrcsLZqgTypH_s0ERZm_BB84fjucmhivJSLOlQtUfnd5RG8AU2W8zdCfAc5yCrLetEmBLwSPD2OqC90t8fEpMgO0eSomlUePnb8fH6OvmWm_-fbOVmCKHoI6OFqiJw1mAmTgaunOMheTpKwChmmmTet6TY3fLG&a_bogus=mj4jDztydq5fFdKS8ciJtIeUGXglrPuytliORE2ueOu7GqzaISPCqOc2GoLOfYERRupwwHA7vdU%2FYDxb%2FoXz11Hpomkvuq0WczAcIhfL0qiIT0XpLrR2CwsqtJtTWQkEYQofJI4l6tma2D%2F4DZriUB5y7ApJsYkpKHaSdrWaE9tkgFT9PqqKuNSdYhexU7xt`,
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