import {useEffect,useState} from 'react';
import {FaUser} from 'react-icons/fa';

export default function MinecraftAvatar({ uuid, className = "account-avatar" }) {
    const [imageFailed, setImageFailed] = useState(false);
    const normalizedUuid = typeof uuid === 'string' ? uuid.trim().replace(/-/g, '') : '';
    const hasValidUuid = /^[a-f0-9]{32}$/i.test(normalizedUuid);

    useEffect(()=>setImageFailed(false),[uuid]);
    return (
        <div className={className} aria-hidden="true">
            {hasValidUuid && !imageFailed ? (
                <img
                    src={`https://mc-heads.net/avatar/${normalizedUuid}/128`}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setImageFailed(true)}
                />
            ) : <FaUser />}
        </div>
    );
}

