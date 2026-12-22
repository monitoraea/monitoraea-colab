import { useState, useEffect } from 'react';

import { useRouter, useUser } from 'dorothy-dna-react';

import styles from './styles.module.scss'

const mapPerspective = {
    1: ['MonitoraEA'],
    2: ['PPPZCM'],
    3: ['Colegiados'],
    4: ['PPEA'],
    5: ['Centros'],
    6: ['Iniciativas Não Governamentais'],
    7: ['Educom&Clima'],
    8: ['Territorial'],
}

/* groups that are not tied to a perspective number: identified by their type, the same on every environment */
const byAlias = {
    redes_am: { label: 'Redes.A&M', color: 'redes_am' },
}

const look = (c) => {
    const special = byAlias[String(c.alias).trim()];
    if (special) return special;
    const perspective = c.descriptor_json.perspective;
    return { label: mapPerspective[perspective]?.[0] ?? '', color: `color_${perspective}` };
}

export default function Home() {

    const { user } = useUser();
    const { currentCommunity, changeRoute } = useRouter();

    const [membership, _membership] = useState(null);

    useEffect(() => {
        _membership(user.membership.sort((a, b) => a.descriptor_json.perspective > b.descriptor_json.perspective ? 1 : -1));
    }, [user])

    const handleCommunityChange = (community) => {
        changeRoute({ community });

        // closeMenu();
    }


    return (<div className={styles['home']}>

        <div className={styles['width-limiter']}>
            <div className={styles.page_title}>Meus Grupos de Trabalho</div>

            {!!membership && membership.map(c =>
                <div className={styles.cada} key={c.id} onClick={()=>handleCommunityChange(c.id)}>

                    <div className={`${styles.ball} ${styles[look(c).color]}`}></div>

                    <div className={`${styles.tag} ${styles[look(c).color]}`}>{look(c).label}</div>

                    <div className={styles.title}>{c.descriptor_json.title}</div>

                </div>
            )}
        </div>

    </div>)
}